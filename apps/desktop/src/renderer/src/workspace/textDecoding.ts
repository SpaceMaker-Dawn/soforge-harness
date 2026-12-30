/**
 * 1133 R-01：导入的小说/剧本文本文件按编码感知解码。
 * 顺序固定：BOM（UTF-8 / UTF-16LE / UTF-16BE）→ 严格 UTF-8 → 严格 GB18030。
 * 全部失败或解出空文本返回 null（由调用方给失败提示，不把乱码送进输入框）。
 */
export type DecodedTextEncoding = 'utf-8' | 'utf-16le' | 'utf-16be' | 'gb18030'

export interface DecodedDocumentText {
  text: string
  encoding: DecodedTextEncoding
  chars: number
}

/** 单次运行随聊天一起发送的文档附件上限（与 harness-agent 的归一化常量保持一致）。 */
export const MAX_ATTACHED_DOCUMENTS = 8
export const MAX_ATTACHED_DOCUMENT_NAME_CHARS = 200
export const MAX_ATTACHED_DOCUMENT_CHARS = 2_000_000

function tryDecode(bytes: Uint8Array, encoding: string): string | null {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

export function decodeDocumentBytes(input: ArrayBuffer | Uint8Array): DecodedDocumentText | null {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length === 0) return null
  let raw: string | null = null
  let encoding: DecodedTextEncoding = 'utf-8'
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    raw = tryDecode(bytes.subarray(3), 'utf-8')
    encoding = 'utf-8'
  } else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    raw = tryDecode(bytes.subarray(2), 'utf-16le')
    encoding = 'utf-16le'
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    raw = tryDecode(bytes.subarray(2), 'utf-16be')
    encoding = 'utf-16be'
  } else {
    raw = tryDecode(bytes, 'utf-8')
    if (raw === null) {
      raw = tryDecode(bytes, 'gb18030')
      encoding = 'gb18030'
    }
  }
  if (raw === null) return null
  const text = raw.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '').trim()
  if (!text) return null
  return { text, encoding, chars: text.length }
}
