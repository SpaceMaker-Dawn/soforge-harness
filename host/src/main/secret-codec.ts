/**
 * 凭据编解码端口（1141 I-04／D-06）。
 *
 * 桌面宿主的实现是 Electron `safeStorage`（`bindings/electron-secret.ts`）；Web 宿主的实现是
 * 数据目录内 0600 权限密钥文件 + AES-256-GCM（`host/src/web/secret-codec.ts`）。两边共用同一
 * 端口：`AuthStore` 与 `WorkbenchLicenseManager` 只认端口，不直接引用 electron。
 */
export interface SecretCodec {
  available(): boolean
  encrypt(plain: string): Buffer
  decrypt(data: Buffer): string
}

/** 缺省占位：不可用即「仅本次运行有效、不落盘」，与旧实现安全存储缺失时的口径一致。 */
export const UNAVAILABLE_SECRET_CODEC: SecretCodec = {
  available: () => false,
  encrypt: () => {
    throw new Error('安全存储不可用')
  },
  decrypt: () => {
    throw new Error('安全存储不可用')
  },
}
