import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs'
import { join } from 'node:path'
import type { HarnessAuditEntry } from '@soforge/harness-runtime'

/** 1134 D-08：活跃审计文件名（永不删除；自然月切换时才轮转）。 */
const AUDIT_ACTIVE_FILE = 'harness-audit.jsonl'
/** 1134 D-08：轮转件保留天数（可经构造参数覆盖）。 */
export const AUDIT_RETENTION_DAYS = 90
const AUDIT_ROTATED_FILE = /^harness-audit-(\d{4})-(\d{2})\.jsonl$/
const DAY_MS = 24 * 60 * 60 * 1000

/** 1134／1135：17 闭键中除 `time`/`client`/`tool` 外的可选键（全键清洗，非闭键不落盘）。 */
const OPTIONAL_AUDIT_KEYS = [
  'skillId',
  'presetId',
  'runId',
  'confirmation',
  'status',
  'errorCode',
  'kind',
  'sessionId',
  'toolCallId',
  'agentId',
  'policyRef',
  'decision',
  'terminationReason',
  'reason',
] as const

export interface HarnessAuditStoreOptions {
  /** 可注入时钟（自然月轮转与保留期判定）；缺省系统时间。 */
  now?: () => Date
  /** 轮转件保留天数（缺省 90）。 */
  retentionDays?: number
}

/**
 * 落盘前的唯一脱敏点（1093 I-02 前置二）：密钥名单逐个替换，再剥控制字符、截断。
 * 长密钥优先，避免短密钥先替换后把长密钥切碎而残留片段。
 */
function cleanAuditValue(value: string, secrets: readonly string[]): string {
  let cleaned = value
  for (const secret of secrets) {
    if (secret) cleaned = cleaned.split(secret).join('[redacted]')
  }
  return cleaned.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 160)
}

function monthKeyOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${date.getFullYear()}-${month}`
}

/**
 * Harness 审计的 JSONL 追加写入器（B14 职责拆分：与 MCP 传输凭据存储分离）。
 *
 * 脱敏名单由 `secrets()` 现取（已配置的模型 apiKey + MCP token），避免持有存储引用；
 * 名单只用于 `split/join`，不回写、不打印。1134 D-08／1135 D-04：17 闭键全键走同一清洗管道——
 * 审计记录里没有「免检字段」。`audit()` 尽力而为（失败只打印），`auditRequired()` 失败抛出；
 * 自然月切换时把活跃文件轮转为 `harness-audit-<YYYY-MM>.jsonl`，超过保留天数的轮转件清掉，
 * 活跃文件 `harness-audit.jsonl` 永不删除。
 */
export class HarnessAuditStore {
  private readonly userDataPath: string
  private readonly auditPath: string
  private readonly secrets: () => readonly string[]
  private readonly now: () => Date
  private readonly retentionDays: number

  constructor(userDataPath: string, secrets: () => readonly string[], options: HarnessAuditStoreOptions = {}) {
    this.userDataPath = userDataPath
    this.auditPath = join(userDataPath, AUDIT_ACTIVE_FILE)
    this.secrets = secrets
    this.now = options.now ?? (() => new Date())
    this.retentionDays =
      typeof options.retentionDays === 'number' && Number.isFinite(options.retentionDays) && options.retentionDays >= 0
        ? options.retentionDays
        : AUDIT_RETENTION_DAYS
    mkdirSync(userDataPath, { recursive: true })
  }

  audit(entry: HarnessAuditEntry): void {
    try {
      this.auditRequired(entry)
    } catch {
      console.error('Harness audit write failed')
    }
  }

  auditRequired(entry: HarnessAuditEntry): void {
    const now = this.now()
    this.#rotateIfNeeded(now)
    this.#purgeExpired(now)
    const secrets = [...this.secrets()].filter((secret) => secret.length > 0).sort((left, right) => right.length - left.length)
    const clean = (value: string) => cleanAuditValue(value, secrets)
    const record: Record<string, string> = {
      time: clean(entry.time),
      client: clean(entry.client),
      tool: clean(entry.tool),
    }
    for (const key of OPTIONAL_AUDIT_KEYS) {
      const value = entry[key]
      if (typeof value === 'string' && value.length > 0) record[key] = clean(value)
    }
    appendFileSync(this.auditPath, `${JSON.stringify(record)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    })
  }

  /** 自然月切换：活跃文件上次写入不在当前自然月时，轮转为 `harness-audit-<YYYY-MM>.jsonl`。 */
  #rotateIfNeeded(now: Date): void {
    let stat
    try {
      stat = statSync(this.auditPath)
    } catch {
      return
    }
    if (!stat.isFile() || stat.size === 0) return
    const currentMonth = monthKeyOf(now)
    const fileMonth = monthKeyOf(new Date(stat.mtimeMs))
    if (fileMonth === currentMonth) return
    const target = join(this.userDataPath, `harness-audit-${fileMonth}.jsonl`)
    if (existsSync(target)) {
      appendFileSync(target, readFileSync(this.auditPath), { encoding: 'utf8', mode: 0o600 })
      rmSync(this.auditPath, { force: true })
    } else {
      renameSync(this.auditPath, target)
    }
  }

  /** 保留期清理：只扫轮转件（`harness-audit-<YYYY-MM>.jsonl`），活跃文件天然不在扫描面。 */
  #purgeExpired(now: Date): void {
    const cutoff = now.getTime() - this.retentionDays * DAY_MS
    let names: string[]
    try {
      names = readdirSync(this.userDataPath)
    } catch {
      return
    }
    for (const name of names) {
      if (!AUDIT_ROTATED_FILE.test(name)) continue
      const path = join(this.userDataPath, name)
      try {
        const stat = statSync(path)
        if (!stat.isFile()) continue
        if (stat.mtimeMs < cutoff) rmSync(path, { force: true })
      } catch {
        // 保留期清理尽力而为，不阻断审计写入
      }
    }
  }
}
