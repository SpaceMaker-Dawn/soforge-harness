import type { AgentRunDocument } from '@soforge/harness-protocol'
import type { ToolDefinition } from '@soforge/harness-tool'
import { normalizeRunDocuments } from '../documents.ts'
import { AgentError } from '../preset.ts'

/**
 * 1133：长文档分页读取工具（`read_document`）。
 *
 * 本轮随消息附带的文档正文不进每轮模型输入（只给清单），模型必须用本工具按
 * offset/limit 分页读取。工具本身不触盘、不写盘，走宿主 `callTool` 直处理
 * （与 `report_unit`/规划工具同形制），不进 `HarnessRuntime.invoke`。
 * 暴露面：仅当本次运行带至少一份文档时由 `capabilitySurfaceOf(preset, documents)` 并入。
 */
export const READ_DOCUMENT_TOOL_ID = 'read_document'
export const READ_DOCUMENT_DEFAULT_LIMIT = 3_000
export const READ_DOCUMENT_MAX_LIMIT = 3_000

export interface ReadDocumentRequest {
  name: string
  offset?: number
  limit?: number
}

export function isReadDocumentInput(value: unknown): value is ReadDocumentRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (typeof record.name !== 'string' || !record.name.trim()) return false
  if (record.offset !== undefined && (typeof record.offset !== 'number' || !Number.isInteger(record.offset) || record.offset < 0)) return false
  if (record.limit !== undefined && (typeof record.limit !== 'number' || !Number.isInteger(record.limit) || record.limit < 1)) return false
  return true
}

export function readDocumentSlice(documents: readonly AgentRunDocument[], input: ReadDocumentRequest): string {
  const normalized = normalizeRunDocuments(documents)
  const name = input.name.trim()
  const doc = normalized.find((item) => item.name === name)
  if (!doc) {
    const known = normalized.map((item) => item.name).join('、')
    throw new AgentError('invalid_arguments', `未找到附件文档：${name}${known ? `（可用：${known}）` : ''}`)
  }
  const total = doc.text.length
  const offset = input.offset ?? 0
  if (offset >= total) {
    return `文档 ${doc.name}：起始位置 ${offset} 已超出总字数 ${total}（共 ${total} 字），全文已读完，无需继续读取。`
  }
  const limit = Math.min(input.limit ?? READ_DOCUMENT_DEFAULT_LIMIT, READ_DOCUMENT_MAX_LIMIT)
  const end = Math.min(offset + limit, total)
  const header = `文档 ${doc.name}（第 ${offset + 1}-${end} 字 / 共 ${total} 字）`
  const tail = end >= total ? '\n（已到文末）' : ''
  return `${header}\n${doc.text.slice(offset, end)}${tail}`
}

export const READ_DOCUMENT_TOOL: ToolDefinition = {
  id: READ_DOCUMENT_TOOL_ID,
  name: '分页读取附件文档',
  description:
    '按页码分页读取本轮随消息附带的文本文档：name 为附件清单里的文档名；offset 为起始字符下标（从 0 开始，缺省 0）；' +
    'limit 为本次读取字符数（缺省 3000，最大 3000）。返回片段自带「第 a-b 字 / 共 n 字」头；' +
    '一次只读一页，读完一页再按 offset 继续读下一页直到覆盖全文，不得臆造未读部分。',
  inputSchema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: '附件清单里的文档名' },
      offset: { type: 'number', description: '起始字符下标（从 0 开始；缺省 0）' },
      limit: { type: 'number', description: '本次读取字符数（缺省 3000，最大 3000）' },
    },
    required: ['name'],
    additionalProperties: false,
  },
  policy: 'allow',
  riskTier: 'read',
  available: true,
}
