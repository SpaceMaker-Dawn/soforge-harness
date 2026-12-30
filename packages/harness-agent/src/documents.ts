import type { AgentRunDocument } from '@soforge/harness-protocol'

/**
 * 1133：随一次运行提交的文档附件归一化。
 * 上限与渲染层 `apps/desktop/src/renderer/src/workspace/textDecoding.ts` 保持一致：
 * 最多 8 份、单份名称 ≤200 字符、单份正文 ≤2,000,000 字符。非法条目静默丢弃（fail closed）。
 */
export const RUN_DOCUMENTS_MAX_COUNT = 8
export const RUN_DOCUMENT_NAME_MAX_CHARS = 200
export const RUN_DOCUMENT_MAX_CHARS = 2_000_000

export interface RunDocumentManifestEntry {
  name: string
  chars: number
}

export function normalizeRunDocuments(raw: unknown): AgentRunDocument[] {
  if (!Array.isArray(raw)) return []
  const documents: AgentRunDocument[] = []
  for (const item of raw) {
    if (documents.length >= RUN_DOCUMENTS_MAX_COUNT) break
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const record = item as Record<string, unknown>
    if (typeof record.text !== 'string') continue
    const text = record.text.replace(/\r\n?/g, '\n')
    if (!text.trim()) continue
    const rawName = typeof record.name === 'string' ? record.name.trim() : ''
    const name = rawName.slice(0, RUN_DOCUMENT_NAME_MAX_CHARS) || `文档 ${documents.length + 1}`
    const clipped = text.length > RUN_DOCUMENT_MAX_CHARS ? text.slice(0, RUN_DOCUMENT_MAX_CHARS) : text
    documents.push({ name, text: clipped })
  }
  return documents
}

export function documentsManifestOf(documents: readonly AgentRunDocument[]): RunDocumentManifestEntry[] {
  return documents.map((doc) => ({ name: doc.name, chars: doc.text.length }))
}
