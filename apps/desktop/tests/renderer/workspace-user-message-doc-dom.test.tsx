import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceUserMessage } from '@/components/workspace/WorkspaceUserMessage'
import type { WorkspaceUserMessage as WorkspaceUserMessageModel } from '@/workspace/types'
import { toastStore } from '@/services/toast'

/**
 * 1133：用户消息气泡的文档文件卡与文本节选。
 *
 * 用户气泡始终以关键输入文字为主体；文档附件渲染文件缩略示意卡（`#i-file`，不渲染 img），
 * 图片引用仍按 img 渲染；仅文档无文字时不出空段落。
 */

afterEach(() => {
  toastStore.set({ visible: false, message: '' })
})

function renderMessage(overrides: Partial<WorkspaceUserMessageModel> = {}) {
  const onCopy = vi.fn()
  const message: WorkspaceUserMessageModel = {
    kind: 'user',
    id: 'msg-user-1',
    text: '请拆解这份小说',
    time: '20:00',
    ...overrides,
  }
  const view = render(<WorkspaceUserMessage message={message} operator="我" onCopy={onCopy} />)
  return { ...view, onCopy }
}

describe('1133 用户消息气泡：文件卡与图片引用分流', () => {
  test('混合引用：图片渲染 img，文件渲染 #i-file 文件卡，文字仍为主体', () => {
    const { container } = renderMessage({
      references: [
        { src: 'data:image/png;base64,AAAA', alt: '参考图 1', label: 'REFERENCE 1', note: 'img.png' },
        { kind: 'file', src: '', alt: '参考图', label: 'DOCUMENT 1', note: 'novel.txt' },
      ],
    })

    const bubble = container.querySelector('.msg-bubble')!
    expect(bubble.querySelector('p')?.textContent).toBe('请拆解这份小说')

    const cards = container.querySelectorAll('.msg-ref')
    expect(cards).toHaveLength(2)

    const imageCard = cards[0]!
    const imageThumb = imageCard.querySelector('img')
    expect(imageThumb).toBeTruthy()
    expect(imageThumb?.getAttribute('src')).toBe('data:image/png;base64,AAAA')
    expect(imageThumb?.getAttribute('alt')).toBe('参考图 1')
    expect(imageCard.querySelector('.msg-ref-thumb-file')).toBeNull()
    expect(imageCard.querySelector('use')).toBeNull()

    const fileCard = cards[1]!
    const fileThumb = fileCard.querySelector('.msg-ref-thumb-file')
    expect(fileThumb).toBeTruthy()
    expect(fileThumb?.querySelector('use')?.getAttribute('href')).toBe('#i-file')
    expect(fileThumb?.querySelector('img')).toBeNull()
    expect(fileCard.querySelector('.msg-ref-copy b')?.textContent).toBe('DOCUMENT 1')
    expect(fileCard.querySelector('.msg-ref-copy small')?.textContent).toBe('novel.txt')

    const buttons = Array.from(container.querySelectorAll('.msg-actions button')).map((node) => node.textContent?.trim())
    expect(buttons).toContain('复制')
    expect(buttons).toContain('编辑')
  })

  test('仅文档无文字：不出空段落，文件卡仍在，编辑按钮给出留空提示', () => {
    const { container } = renderMessage({
      text: '',
      references: [{ kind: 'file', src: '', alt: '参考图', label: 'DOCUMENT 1', note: 'novel.txt' }],
    })

    expect(container.querySelector('.msg-bubble p')).toBeNull()
    expect(container.querySelector('.msg-ref-thumb-file use')?.getAttribute('href')).toBe('#i-file')

    const edit = screen.getByRole('button', { name: '编辑' })
    act(() => {
      fireEvent.click(edit)
    })
    expect(toastStore.get().message).toBe('提示词编辑将在数据接入后开放')
  })

  test('无引用对照臂：无引用区、无编辑按钮，复制仍回传正文', () => {
    const { container, onCopy } = renderMessage()

    expect(container.querySelector('.msg-refs')).toBeNull()
    expect(container.querySelector('.msg-ref-thumb-file')).toBeNull()
    expect(screen.queryByRole('button', { name: '编辑' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '复制' }))
    expect(onCopy).toHaveBeenCalledWith('请拆解这份小说')
  })
})
