import { describe, expect, test } from 'vitest'
import { decodeDocumentBytes } from '@/workspace/textDecoding'

describe('1133 R-01 小说文件编码感知解码', () => {
  test('无 BOM UTF-8 文本正常解码并统一换行', () => {
    const bytes = new TextEncoder().encode('第一章 风起\r\n少年推门而入。\r\n')
    const decoded = decodeDocumentBytes(bytes)
    expect(decoded?.encoding).toBe('utf-8')
    expect(decoded?.text).toBe('第一章 风起\n少年推门而入。')
    expect(decoded?.chars).toBe(decoded?.text.length)
  })

  test('GB18030（含 GBK 字节）回退解码为可读中文', () => {
    const bytes = Uint8Array.from([0xd6, 0xd0, 0xce, 0xc4, 0xd0, 0xa1, 0xcb, 0xb5, 0xb5, 0xda, 0xd2, 0xbb, 0xd5, 0xc2])
    const decoded = decodeDocumentBytes(bytes)
    expect(decoded?.encoding).toBe('gb18030')
    expect(decoded?.text).toBe('中文小说第一章')
  })

  test('UTF-8 BOM 被剥离、UTF-16LE / UTF-16BE BOM 正常解码', () => {
    const utf8 = Uint8Array.from([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('楔子')])
    expect(decodeDocumentBytes(utf8)).toMatchObject({ text: '楔子', encoding: 'utf-8' })
    const le = Uint8Array.from([0xff, 0xfe, 0x54, 0x69, 0x50, 0x5b])
    expect(decodeDocumentBytes(le)?.text).toBe('楔子')
    const be = Uint8Array.from([0xfe, 0xff, 0x69, 0x54, 0x5b, 0x50])
    expect(decodeDocumentBytes(be)?.text).toBe('楔子')
  })

  test('空文件、纯空白与非法字节返回 null', () => {
    expect(decodeDocumentBytes(new Uint8Array())).toBeNull()
    expect(decodeDocumentBytes(new TextEncoder().encode('  \n\t '))).toBeNull()
    expect(decodeDocumentBytes(Uint8Array.from([0x81]))).toBeNull()
  })
})
