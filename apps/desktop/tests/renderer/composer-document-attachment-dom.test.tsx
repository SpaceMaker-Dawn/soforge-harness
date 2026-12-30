import { createRef } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment, WorkspaceComposerHandle } from '@/components/WorkspaceComposer'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { fallbackModelState } from '@/services/models'
import { toastStore } from '@/services/toast'

/**
 * 1133：输入区文档附件交互（桌面 Composer 挂载态）。
 *
 * 判据面：
 * - 导入章节文件不改输入框（`onChapterImport` 不再被触发），按编码感知解码后以 DOCUMENT 文件卡
 *   出现在 `.attach-list`；GBK 小说不再乱码；
 * - 上限 8 份、解码失败不新增、单枚移除后序号重排、切模式清空、`clearAfterSend` 清空；
 * - 仅文档无文字（含 `payloadRequired` 预设）可提交，`onRunAgent` 带 `documents` 且 `text` 只留用户指令；
 * - 预算估算请求随文档附件重算并携带 `documents`。
 */

const AGENT_ID = 'agent-script'
const AGENT = {
  presetId: AGENT_ID,
  name: '剧本统筹智能体',
  version: '1',
  capabilities: ['llm.complete'],
  available: true,
  longTask: { maxTurns: 120, unitChars: 4000 },
}
const PAYLOAD_AGENT_ID = 'agent-payload'
const PAYLOAD_AGENT = {
  ...AGENT,
  presetId: PAYLOAD_AGENT_ID,
  name: '需输入智能体',
  payloadRequired: true,
}

const ENV: ComposerEnvironment = { name: null, path: null, branch: null }
const CONTEXT_USAGE = { percent: 0, usedTokens: 0, windowTokens: 0, model: null, estimated: false }

const stub = vi.hoisted(() => ({
  budgetCalls: [] as Array<{
    presetId: string
    input: { instruction?: string; documents?: { name: string; text: string }[] }
  }>,
  agentsList: [] as unknown[],
}))

const bridgeCache = new Map<string, unknown>()
const bridge = new Proxy<Record<string, unknown>>(
  {
    agentsList: async () => ({ ok: true, data: { agents: stub.agentsList } }),
    agentsBudgetEstimate: async (params: {
      presetId: string
      input: { instruction?: string; documents?: { name: string; text: string }[] }
    }) => {
      stub.budgetCalls.push(params)
      return { ok: true, data: null }
    },
    modelsList: async () => ({ ok: true, data: fallbackModelState() }),
  },
  {
    get(target, key: string) {
      if (key in target) return target[key]
      if (!bridgeCache.has(key)) {
        bridgeCache.set(key, String(key).startsWith('on') ? () => () => {} : async () => ({ ok: true, data: [] }))
      }
      return bridgeCache.get(key)
    },
  },
)
Object.defineProperty(window, 'soforgeDesktop', { value: bridge, configurable: true })

function composerProps(overrides: Record<string, unknown> = {}) {
  return {
    value: '请拆解这份小说',
    mode: 't2i' as never,
    running: false,
    runProgress: 0,
    runStep: 0,
    runSteps: 0,
    runCount: 0,
    runStage: 0,
    runArchive: false,
    invocation: 'local' as never,
    environment: ENV,
    contextUsage: CONTEXT_USAGE,
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    activeAgentId: AGENT_ID,
    seatSource: 'auto' as const,
    seatLocked: false,
    onSeatPick: vi.fn(),
    onChapterImport: vi.fn(),
    organizePrompt: false,
    onOrganizePromptChange: vi.fn(),
    onRunAgent: vi.fn(),
    isDraftCommand: () => false,
    onCancel: vi.fn(),
    onOpenFolder: vi.fn(),
    onRefreshBranch: vi.fn(),
    onOpenModelSettings: vi.fn(),
    planPhase: null as 'planning' | 'review' | 'locked' | null,
    planBusy: false,
    onTogglePlan: vi.fn(),
    ...overrides,
  }
}

function fileOf(name: string, bytes: Uint8Array): File {
  const file = new File([bytes], name, { type: 'text/plain' })
  const copy = new Uint8Array(bytes)
  Object.defineProperty(file, 'arrayBuffer', { value: async () => Promise.resolve(copy.buffer) })
  return file
}

function utf8File(name: string, text: string): File {
  return fileOf(name, new TextEncoder().encode(text))
}

async function importFile(container: HTMLElement, file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => {
    fireEvent.change(input)
    await Promise.resolve()
  })
}

beforeEach(() => {
  stub.budgetCalls = []
  stub.agentsList = [AGENT]
  agentCatalogStore.set([AGENT] as never)
  agentCatalogStatusStore.set('ready')
})

afterEach(() => {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  toastStore.set({ visible: false, message: '' })
})

describe('1133 输入区文档附件：导入、文件卡与解码', () => {
  test('导入 GBK 小说：不覆盖输入框、不触发 onChapterImport，显示 DOCUMENT 文件卡并正常解码', async () => {
    const onChapterImport = vi.fn()
    const onChange = vi.fn()
    const onRunAgent = vi.fn()
    const onSubmit = vi.fn()
    const props = composerProps({ value: '还没发的草稿', onChapterImport, onChange, onRunAgent, onSubmit })
    const { container } = render(<WorkspaceComposer {...props} />)

    // 「中文小说第一章」的 GBK 字节
    const gbk = Uint8Array.from([
      0xd6, 0xd0, 0xce, 0xc4, 0xd0, 0xa1, 0xcb, 0xb5, 0xb5, 0xda, 0xd2, 0xbb, 0xd5, 0xc2,
    ])
    await importFile(container, fileOf('novel.txt', gbk))

    const row = await screen.findByTestId('attach-document-row')
    expect(row).toHaveTextContent('DOCUMENT 1')
    expect(row).toHaveTextContent('novel.txt')
    expect(row.querySelector('use')?.getAttribute('href')).toBe('#i-file')
    expect(row.querySelector('img')).toBeNull()
    expect(toastStore.get().message).toBe('已附加文档 novel.txt')
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('还没发的草稿')
    expect(onChapterImport).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()

    // 输入框保持用户指令，按下 Enter 只把指令与已解码文档交给智能体
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onRunAgent).toHaveBeenCalledTimes(1)
    expect(onRunAgent.mock.calls[0]?.[0]).toMatchObject({
      presetId: AGENT_ID,
      text: '还没发的草稿',
      documents: [{ name: 'novel.txt', text: '中文小说第一章' }],
    })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test('解码失败：不新增文件卡并播报读取失败；纯空白文件同样拒绝', async () => {
    const { container } = render(<WorkspaceComposer {...composerProps()} />)

    await importFile(container, fileOf('broken.txt', new Uint8Array([0x81])))
    await waitFor(() => expect(toastStore.get().message).toBe('读取文件失败'))
    expect(screen.queryByTestId('attach-document-row')).toBeNull()

    toastStore.set({ visible: false, message: '' })
    await importFile(container, utf8File('blank.txt', '  \r\n\t '))
    await waitFor(() => expect(toastStore.get().message).toBe('读取文件失败'))
    expect(screen.queryByTestId('attach-document-row')).toBeNull()
  })

  test('上限 8 份：第 9 份提示 maxDocuments 且不追加；移除单枚后序号重排', async () => {
    const { container } = render(<WorkspaceComposer {...composerProps()} />)

    for (let index = 1; index <= 8; index += 1) {
      await importFile(container, utf8File(`n${index}.txt`, `第${index}章正文`))
      await waitFor(() => expect(screen.getAllByTestId('attach-document-row')).toHaveLength(index))
    }
    toastStore.set({ visible: false, message: '' })
    await importFile(container, utf8File('n9.txt', '第九章正文'))
    await waitFor(() => expect(toastStore.get().message).toBe('文档附件最多 8 份'))
    expect(screen.getAllByTestId('attach-document-row')).toHaveLength(8)

    // 移除第一份：余下卡片重排为 DOCUMENT 1..7，首枚换成 n2.txt
    fireEvent.click(screen.getAllByRole('button', { name: '移除文档附件' })[0]!)
    const rows = screen.getAllByTestId('attach-document-row')
    expect(rows).toHaveLength(7)
    expect(rows[0]).toHaveTextContent('DOCUMENT 1')
    expect(rows[0]).toHaveTextContent('n2.txt')
    expect(rows[0]).not.toHaveTextContent('n1.txt')
    expect(rows[6]).toHaveTextContent('DOCUMENT 7')
  })

  test('切模式与 clearAfterSend 都会清空文档附件', async () => {
    const ref = createRef<WorkspaceComposerHandle>()
    const { container, rerender } = render(<WorkspaceComposer ref={ref} {...composerProps()} />)

    await importFile(container, utf8File('a.txt', '第一回正文'))
    await screen.findByTestId('attach-document-row')
    await importFile(container, utf8File('b.txt', '第二回正文'))
    await waitFor(() => expect(screen.getAllByTestId('attach-document-row')).toHaveLength(2))

    await act(async () => {
      ref.current?.clearAfterSend()
    })
    expect(screen.queryByTestId('attach-document-row')).toBeNull()

    await importFile(container, utf8File('c.txt', '第三回正文'))
    await screen.findByTestId('attach-document-row')
    rerender(<WorkspaceComposer ref={ref} {...composerProps({ mode: 'edit' as never })} />)
    await waitFor(() => expect(screen.queryByTestId('attach-document-row')).toBeNull())
  })

  test('仅文档无文字可提交（含 payloadRequired 预设）', async () => {
    const onRunAgent = vi.fn()
    const { container, unmount } = render(
      <WorkspaceComposer {...composerProps({ value: '', onRunAgent })} />,
    )
    await importFile(container, utf8File('novel.txt', '只有文档没有指令'))
    const row = await screen.findByTestId('attach-document-row')
    expect(row).toHaveTextContent('novel.txt')

    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onRunAgent).toHaveBeenCalledTimes(1)
    expect(onRunAgent.mock.calls[0]?.[0]).toEqual({
      presetId: AGENT_ID,
      text: '',
      source: 'auto',
      documents: [{ name: 'novel.txt', text: '只有文档没有指令' }],
    })
    expect(toastStore.get().message).not.toContain('请填写创作指令')

    unmount()
    agentCatalogStore.set([PAYLOAD_AGENT] as never)
    const requiredRun = vi.fn()
    const second = render(
      <WorkspaceComposer {...composerProps({ value: '', activeAgentId: PAYLOAD_AGENT_ID, onRunAgent: requiredRun })} />,
    )
    await importFile(second.container, utf8File('novel.txt', '需要输入字段但带文档'))
    await screen.findByTestId('attach-document-row')
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(requiredRun).toHaveBeenCalledTimes(1)
    expect(requiredRun.mock.calls[0]?.[0]).toMatchObject({
      presetId: PAYLOAD_AGENT_ID,
      text: '',
      documents: [{ name: 'novel.txt', text: '需要输入字段但带文档' }],
    })
  })

  test('预算估算随文档附件重算并携带 documents 入参', async () => {
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    await waitFor(() => expect(stub.budgetCalls.length).toBeGreaterThan(0))

    await importFile(container, utf8File('a.txt', '第一回'))
    await importFile(container, utf8File('b.txt', '第二回'))
    await waitFor(
      () => {
        const last = stub.budgetCalls.at(-1)
        expect(last?.input.documents).toEqual([
          { name: 'a.txt', text: '第一回' },
          { name: 'b.txt', text: '第二回' },
        ])
        expect(last?.input.instruction).toBe('请拆解这份小说')
      },
      { timeout: 3000 },
    )
  })
})
