/**
 * 1104 验收探针启动器（仓外）。
 * 用法：node tmp/acceptance-1104/run-probe.mjs --flow <file.cjs> --tag <tag> [--profile p1] [--w 1320 --h 860] [--reduced-motion] [--fresh]
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const HERE = join(ROOT, 'tmp/acceptance-1104')
const APP_DIR = join(ROOT, 'apps/desktop')
const ENTRY = join(APP_DIR, 'out/main/index.js')
const PROBE_MAIN = join(HERE, 'probe-main.cjs')

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : fallback
}
const has = (name) => process.argv.includes(`--${name}`)

const flow = arg('flow', '')
const tag = arg('tag', 'probe')
const profile = arg('profile', `p-${tag}`)
const w = arg('w', '0')
const h = arg('h', '0')
const quitMs = arg('kill-after', '150000')
if (!flow || !existsSync(join(HERE, flow))) {
  console.error(`--flow 需要 ${HERE} 下存在的文件名，收到：${flow}`)
  process.exit(2)
}
if (!existsSync(ENTRY)) {
  console.error(`缺少构建产物 ${ENTRY}`)
  process.exit(2)
}

const electron = createRequire(import.meta.url)('electron')
const sandboxBase = has('fresh') || !existsSync(join(HERE, 'userdata', profile))
  ? (() => {
      const d = join(HERE, 'userdata', profile)
      rmSync(d, { recursive: true, force: true })
      mkdirSync(d, { recursive: true })
      return d
    })()
  : join(HERE, 'userdata', profile)
const userData = resolve(sandboxBase, 'userdata')
mkdirSync(userData, { recursive: true })
const appData = resolve(sandboxBase, 'appdata')
const localAppData = resolve(sandboxBase, 'localappdata')
mkdirSync(appData, { recursive: true })
mkdirSync(localAppData, { recursive: true })

const outPath = join(HERE, `probe-${tag}.json`)
const logPath = join(HERE, `probe-${tag}.log`)
const argv = [`--user-data-dir=${userData}`]
if (has('reduced-motion')) argv.push('--force-prefers-reduced-motion')
argv.push(PROBE_MAIN)

const env = {
  ...process.env,
  APPDATA: appData,
  LOCALAPPDATA: localAppData,
  SOFORGE_APP_ENTRY: ENTRY,
  SOFORGE_PROBE_FLOW: join(HERE, flow),
  SOFORGE_PROBE_OUT: outPath,
  SOFORGE_PROBE_LOG: logPath,
  SOFORGE_PROBE_QUIT_MS: String(quitMs),
  SOFORGE_PROBE_W: w,
  SOFORGE_PROBE_H: h,
}
delete env.ELECTRON_RUN_AS_NODE

const t0 = Date.now()
const child = spawn(electron, argv, { cwd: APP_DIR, env, stdio: ['ignore', 'pipe', 'pipe'] })
let stdout = ''
let stderr = ''
child.stdout.on('data', (c) => (stdout += c))
child.stderr.on('data', (c) => (stderr += c))
const killer = setTimeout(() => {
  console.error(`[runner] timeout ${quitMs + 15000}ms, taskkill`)
  spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
}, Number(quitMs) + 15000)

const rc = await new Promise((res) => {
  child.on('error', (e) => {
    console.error(`[runner] spawn failed ${e.message}`)
    res(2)
  })
  child.on('close', (code) => res(code ?? 1))
})
clearTimeout(killer)
writeFileSync(join(HERE, `probe-${tag}.stdout.log`), stdout)
writeFileSync(join(HERE, `probe-${tag}.stderr.log`), stderr)

console.log(`[runner] rc=${rc} elapsed=${Date.now() - t0}ms out=${outPath}`)
if (stderr.trim()) console.log(`[runner] stderr tail: ${stderr.split('\n').filter(Boolean).slice(-6).join(' | ')}`)
if (existsSync(outPath)) {
  const j = JSON.parse(readFileSync(outPath, 'utf8'))
  console.log(`[runner] steps=${Object.keys(j.steps).join(',')} errors=${j.errors.length}`)
  for (const e of j.errors.slice(0, 10)) console.log(`[runner]  ERR ${String(e).slice(0, 240)}`)
}
process.exit(rc)
