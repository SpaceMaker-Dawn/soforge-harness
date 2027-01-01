import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import type { SecretCodec } from '../main/secret-codec'
import type { WorkspaceKeyProtector } from '../main/workspace-snapshot'

/**
 * Web 宿主凭据编解码（1141 D-06）：数据目录内 0600 密钥文件 + AES-256-GCM。
 *
 * 形态：`SFS1`（4 字节魔数）| iv(12) | tag(16) | ciphertext。
 * 只用于落盘密文（auth.bin / workbench-*.bin / 工作区快照字段 / 模型连接 Key），
 * 密文与密钥都不进协议消息、日志、审计与任务快照。
 */
const KEY_FILE = 'secret.key'
const KEY_BYTES = 32
const MAGIC = Buffer.from('SFS1', 'utf8')

function loadOrCreateKey(dataDir: string): Buffer {
  mkdirSync(dataDir, { recursive: true })
  const file = join(dataDir, KEY_FILE)
  if (existsSync(file)) {
    const key = readFileSync(file)
    if (key.byteLength === KEY_BYTES) return key
    // 损坏或长度不符的密钥无法解旧密文：重新生成（旧密文解密失败由调用方按缺省回落）
  }
  const key = randomBytes(KEY_BYTES)
  writeFileSync(file, key, { mode: 0o600 })
  try {
    chmodSync(file, 0o600)
  } catch {
    // Windows 上 chmod 语义有限，忽略
  }
  return key
}

export function createFileSecretCodec(dataDir: string): SecretCodec {
  let key: Buffer | null = null
  const ensureKey = (): Buffer => {
    if (!key) key = loadOrCreateKey(dataDir)
    return key
  }
  return {
    available: () => true,
    encrypt: (plain) => {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', ensureKey(), iv)
      const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
      return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext])
    },
    decrypt: (data) => {
      if (!data.subarray(0, 4).equals(MAGIC)) throw new Error('密文头不合法')
      const iv = data.subarray(4, 16)
      const tag = data.subarray(16, 32)
      const ciphertext = data.subarray(32)
      const decipher = createDecipheriv('aes-256-gcm', ensureKey(), iv)
      decipher.setAuthTag(tag)
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
    },
  }
}

/** 把 SecretCodec 适配成工作区快照/模型连接使用的 `WorkspaceKeyProtector`（base64 字符串形制）。 */
export function createFileKeyProtector(codec: SecretCodec): WorkspaceKeyProtector {
  return {
    available: () => codec.available(),
    seal: (value) => codec.encrypt(value).toString('base64'),
    open: (value) => codec.decrypt(Buffer.from(value, 'base64')),
  }
}
