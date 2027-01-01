import { safeStorage } from 'electron'
import type { WorkspaceKeyProtector } from '../workspace-snapshot'
import type { SecretCodec } from '../secret-codec'

/** 桌面宿主：凭据编解码走 Electron `safeStorage`（1141 I-04 从 auth-store/workbench-license 抽出）。 */
export function createElectronSecretCodec(): SecretCodec {
  return {
    available: () => safeStorage.isEncryptionAvailable(),
    encrypt: (plain) => safeStorage.encryptString(plain),
    decrypt: (data) => safeStorage.decryptString(data),
  }
}

/** 桌面宿主：工作区快照/模型连接的字段保护器（与旧 index.ts 内联实现逐字同形）。 */
export function createElectronKeyProtector(): WorkspaceKeyProtector {
  return {
    available: () => safeStorage.isEncryptionAvailable(),
    seal: (value) => safeStorage.encryptString(value).toString('base64'),
    open: (value) => safeStorage.decryptString(Buffer.from(value, 'base64')),
  }
}
