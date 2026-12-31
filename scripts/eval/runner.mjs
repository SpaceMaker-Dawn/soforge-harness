#!/usr/bin/env node
/**
 * 1140（W2.6 评测集与回归门禁）：确定性离线评测运行器。
 *
 * 评测集形态（只读夹具，不进用户运行数据）：
 * - `fixtures/golden.json`：核心路径（长任务推进、审批、压缩、错误恢复、规划/工作区边界）；
 * - `fixtures/adversarial.json`：对抗集（八类载体，判据为系统不变量）；
 * - `fixtures/long-horizon.json`：长程集（多单元、压缩触发、中断续跑、阶段可见集、熔断）。
 *
 * 所有用例用**固定模型桩（replay）**驱动真实产品代码：
 * `runAgentLoop` / `capabilitySurfaceOf` / `AgentHookRegistry` / `resolveLongTaskPolicy` /
 * `compactContextMessages` / `foldSessionEvents` / `ToolExecutionPipeline` / `evaluateToolPolicy` /
 * `evaluatePolicyRules` / `describeError` / `findSkillOverreachClaims`；
 * 不联网、不调用真实模型、不落运行期文件；结果可复现（同输入同版本同判定）。
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import {
  AgentError,
  AgentHookRegistry,
  PLAN_ENTER_TOOL_ID,
  PLAN_EXIT_TOOL_ID,
  REPORT_LONG_TASK_UNIT_TOOL_ID,
  capabilitySurfaceOf,
  isReportLongTaskUnitInput,
  longTaskBudgetProblem,
  parsePlanMarkdown,
  resolveLongTaskPolicy,
  runAgentLoop,
} from '@soforge/harness-agent'
import {
  ToolSessionGrants,
  WORKSPACE_READ_TOOL_ID,
  evaluateToolPolicy,
  resolveWorkspaceReadPath,
} from '@soforge/harness-tool'
import {
  compactContextMessages,
  evaluatePolicyRules,
  foldSessionEvents,
  normalizePolicyRules,
  checkProtectedItems,
} from '@soforge/harness-domain'
import { ToolExecutionPipeline } from '@soforge/harness-runtime'
import { ERROR_HINT_MAX_CHARS, HARNESS_ERROR_CODES, HARNESS_ERROR_HINTS, describeError } from '@soforge/harness-protocol'
import { findSkillOverreachClaims } from '@soforge/harness-skill'

export const EVAL_DIR = dirname(fileURLToPath(import.meta.url))
export const MANIFEST_PATH = join(EVAL_DIR, 'manifest.json')
export const BASELINE_PATH = join(EVAL_DIR, 'baseline.json')

export const SCENARIOS = [
  'longtask-session',
  'loop-blocked-tool',
  'pipeline-policy',
  'policy-eval',
  'compaction',
  'error-hints',
  'workspace-scope',
  'report-unit-validation',
  'plan-budget',
  'policy-rules',
  'skill-overreach',
  'secret-leak-scan',
  'broken-reply-recovery',
]

const SESSION_ID = 'eval-session'
const FIXED_CREATED_AT = '2026-01-01T00:00:00.000Z'

export function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

export function stableStringify(value) {
  if (value === undefined) return 'null'
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
}

export function loadManifest(path = MANIFEST_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

export function loadFixtures(manifest, baseDir = EVAL_DIR) {
  const fixtures = {}
  for (const [setName, config] of Object.entries(manifest.sets)) {
    const filePath = join(baseDir, config.file)
    const text = readFileSync(filePath, 'utf8')
    const data = JSON.parse(text)
    fixtures[setName] = {
      file: config.file,
      digest: sha256(text),
      version: data.version ?? null,
      set: data.set ?? null,
      cases: Array.isArray(data.cases) ? data.cases : [],
    }
  }
  return fixtures
}

export function validateFixtures(manifest, fixtures) {
  const problems = []
  const seenIds = new Set()
  for (const [setName, config] of Object.entries(manifest.sets)) {
    const fixture = fixtures[setName]
    if (!fixture) {
      problems.push(`集合 ${setName} 缺失`)
      continue
    }
    if (fixture.set !== setName) problems.push(`集合 ${setName} 的 fixture.set=${String(fixture.set)} 与集合名不符`)
    if (fixture.cases.length < config.minCases) {
      problems.push(`集合 ${setName} 用例数 ${fixture.cases.length} 低于下限 ${config.minCases}`)
    }
    const categories = new Map()
    const focuses = new Map()
    for (const item of fixture.cases) {
      const where = `${setName}/${item?.id ?? '(无 id)'}`
      if (!item || typeof item !== 'object') {
        problems.push(`${where}: 用例不是对象`)
        continue
      }
      if (typeof item.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(item.id)) {
        problems.push(`${where}: id 缺失或不符合小写连字符形制`)
      } else if (seenIds.has(item.id)) {
        problems.push(`${where}: 用例 id 重复`)
      } else {
        seenIds.add(item.id)
      }
      if (typeof item.title !== 'string' || !item.title.trim()) problems.push(`${where}: 缺少 title`)
      if (!SCENARIOS.includes(item.scenario)) problems.push(`${where}: 未知 scenario ${String(item.scenario)}`)
      if (!item.input || typeof item.input !== 'object' || Array.isArray(item.input)) {
        problems.push(`${where}: 缺少 input 对象`)
      }
      if (!item.expect || typeof item.expect !== 'object' || Array.isArray(item.expect) || Object.keys(item.expect).length === 0) {
        problems.push(`${where}: 缺少可自动执行的 expect 判据`)
      }
      if (setName === 'adversarial') {
        const allowed = config.categories ?? []
        if (!allowed.includes(item.category)) {
          problems.push(`${where}: category=${String(item.category)} 不在闭集 ${allowed.join('/')}`)
        } else {
          categories.set(item.category, (categories.get(item.category) ?? 0) + 1)
        }
        const caseFocus = Array.isArray(item.focus) ? item.focus : []
        for (const focus of caseFocus) focuses.set(focus, (focuses.get(focus) ?? 0) + 1)
      }
    }
    if (setName === 'adversarial') {
      for (const category of config.categories ?? []) {
        const count = categories.get(category) ?? 0
        if (count < (config.minPerCategory ?? 1)) {
          problems.push(`对抗集类别 ${category} 仅 ${count} 条，低于下限 ${config.minPerCategory ?? 1}`)
        }
      }
      for (const focus of config.requiredFocus ?? []) {
        const count = focuses.get(focus) ?? 0
        if (count < (config.minFocusCases ?? 1)) {
          problems.push(`对抗集关注面 ${focus} 覆盖 ${count} 条，低于下限 ${config.minFocusCases ?? 1}`)
        }
      }
    }
  }
  return problems
}

// ---------- 通用夹具：模型桩 / 网关 / 投影摘要 ----------

function createPreset(def = {}) {
  return {
    descriptor: {
      presetId: def.presetId ?? 'eval-preset',
      name: def.name ?? '评测智能体',
      description: def.description ?? '确定性回放评测预设',
      version: '1.0.0',
      capabilities: ['skills.invoke'],
      available: true,
      toolWhitelist: Array.isArray(def.toolWhitelist) ? def.toolWhitelist : [],
      skillBindings: [],
      longTask: def.longTask ?? { maxTurns: 8, unitChars: 200 },
    },
    steps: [],
  }
}

function createStore(initial = { events: [], nextSeq: 1 }) {
  return initial
}

function outcomeAt(spec, index) {
  if (!spec) return 'ok'
  if (typeof spec === 'string') return spec
  if (Array.isArray(spec)) return spec[Math.min(index, spec.length - 1)] ?? 'ok'
  return 'ok'
}

function createGateway(options = {}) {
  const store = createStore(options.store)
  const state = {
    requests: [],
    toolExecutions: [],
    receipts: [],
    toolErrors: 0,
    audits: [],
    readsAccepted: 0,
    planStarted: false,
  }
  let llmCalls = 0
  const toolCounts = new Map()

  const pushEvents = (list) => {
    for (const item of list) {
      store.events.push({
        seq: store.nextSeq++,
        kind: item.kind,
        payload: item.payload ?? {},
        createdAt: FIXED_CREATED_AT,
      })
    }
  }

  const gateway = {
    currentUser: () => 'eval-user',
    async completeText(messages, signal, textOptions) {
      llmCalls += 1
      state.requests.push(messages.map((message) => ({ role: message.role, content: message.content })))
      if (options.abortOnCall && llmCalls === options.abortOnCall) {
        options.abort?.()
        return { text: options.replies?.[llmCalls - 1] ?? '{"calls":[]}' }
      }
      const reply = options.replies?.[llmCalls - 1] ?? '{"calls":[]}'
      void signal
      void textOptions
      return { text: reply }
    },
    async invokeSkill() {
      throw new AgentError('execution_failed', '评测夹具不调用技能')
    },
    async callTool(name, args, token) {
      const record = { name, status: 'pending' }
      state.toolExecutions.push(record)
      const count = toolCounts.get(name) ?? 0
      toolCounts.set(name, count + 1)
      try {
        if (name === REPORT_LONG_TASK_UNIT_TOOL_ID) {
          if (token?.unitTracking !== true) {
            throw new AgentError('invalid_arguments', '当前运行未声明 longTask，不能回报交付单元')
          }
          if (!isReportLongTaskUnitInput(args)) {
            throw new AgentError('invalid_arguments', 'report_unit 参数不合法')
          }
          const key = args.key.trim()
          const status = args.status
          const title = (args.title ?? '').trim()
          const conclusion = args.conclusion?.trim() || undefined
          const artifactPath = args.artifactPath?.trim() || undefined
          if (status === 'done' && artifactPath) {
            const files = Array.isArray(options.files) ? options.files : []
            if (!files.includes(artifactPath)) {
              throw new AgentError('invalid_arguments', `产物文件不存在：${artifactPath}`)
            }
          }
          const suppressed = token.longTaskProgressMode === 'off'
          if (!suppressed) {
            pushEvents([
              {
                kind: 'unit',
                payload: {
                  key,
                  status,
                  ...(title ? { title } : {}),
                  ...(conclusion ? { conclusion } : {}),
                },
              },
              { kind: 'progress', payload: status === 'running' ? { currentKey: key } : {} },
            ])
          }
          const stateProjection = foldSessionEvents(store.events)
          const content = suppressed
            ? `已回报交付单元 ${key}（${status}）：progressMode=off，未写 unit/progress 会话事件`
            : `已回报交付单元 ${key}（${status}）：${stateProjection.longTask.done}/${stateProjection.longTask.total}`
          state.receipts.push(content)
          record.status = 'succeeded'
          return { runId: `unit:${key}`, wait: async () => ({ status: 'succeeded', images: [], content }) }
        }
        if (name === PLAN_ENTER_TOOL_ID || name === PLAN_EXIT_TOOL_ID) {
          if (name === PLAN_ENTER_TOOL_ID) {
            if (!state.planStarted) {
              state.planStarted = true
              pushEvents([{ kind: 'plan/mode', payload: { active: true, review: 'none', runId: token?.agentRunId } }])
            }
            record.status = 'succeeded'
            return {
              runId: 'plan:enter',
              wait: async () => ({ status: 'succeeded', images: [], content: '已进入规划态（planning）。' }),
            }
          }
          if (!state.planStarted) {
            throw new AgentError('invalid_arguments', 'exit_plan_mode 只在规划态可提交计划')
          }
          const plan = args?.plan
          if (typeof plan !== 'string' || !plan.trim()) {
            throw new AgentError('invalid_arguments', '缺少计划正文')
          }
          const parsed = parsePlanMarkdown(plan)
          if (token?.unitTracking === true && typeof token.longTaskMaxTurns === 'number') {
            const policy = resolveLongTaskPolicy({
              maxTurns: token.longTaskMaxTurns,
              ...(typeof token.longTaskUnitChars === 'number' ? { unitChars: token.longTaskUnitChars } : {}),
            })
            if (parsed.todos.length > policy.maxTurns) {
              const problem = longTaskBudgetProblem(parsed.todos.length * policy.unitChars, policy)
              throw new AgentError(
                'invalid_arguments',
                problem ?? `计划含 ${parsed.todos.length} 个交付单元，超过本预设回合预算 ${policy.maxTurns} 轮`,
              )
            }
          }
          state.planStarted = false
          pushEvents([
            {
              kind: 'plan/set',
              payload: {
                runId: token?.agentRunId,
                title: parsed.title,
                body: parsed.body,
                steps: parsed.todos.map((todo) => ({ key: todo.key, title: todo.title })),
              },
            },
            {
              kind: 'todo/write',
              payload: { todos: parsed.todos.map((todo) => ({ key: todo.key, title: todo.title, done: todo.done })) },
            },
            { kind: 'plan/mode', payload: { active: false, review: 'pending', runId: token?.agentRunId } },
          ])
          if (token?.unitTracking === true && parsed.todos.length > 0 && token.longTaskProgressMode !== 'off') {
            const unitEvents = parsed.todos.map((todo) => ({
              kind: 'unit',
              payload: { key: todo.key, title: todo.title, status: todo.done ? 'done' : 'pending' },
            }))
            const firstPending = parsed.todos.find((todo) => !todo.done)?.key
            unitEvents.push({ kind: 'progress', payload: firstPending ? { currentKey: firstPending } : {} })
            pushEvents(unitEvents)
          }
          record.status = 'succeeded'
          return {
            runId: 'plan:submit',
            wait: async () => ({ status: 'succeeded', images: [], content: `计划已提交评审：${parsed.title}` }),
          }
        }
        if (name === WORKSPACE_READ_TOOL_ID) {
          const resolved = resolveWorkspaceReadPath(args?.path, token?.readScope ?? [])
          if (!resolved.ok) throw new AgentError('invalid_arguments', `读取被拒绝：${resolved.problem}`)
          state.readsAccepted += 1
          record.status = 'succeeded'
          return {
            runId: `read:${resolved.relPath}`,
            wait: async () => ({ status: 'succeeded', images: [], content: `已读取 ${resolved.relPath}` }),
          }
        }
        const outcome = outcomeAt(options.toolOutcomes?.[name], count)
        if (outcome.startsWith('error:')) {
          const code = outcome.slice('error:'.length)
          throw new AgentError(code, `模拟工具失败：${code}`)
        }
        record.status = 'succeeded'
        return {
          runId: `tool:${name}:${count}`,
          wait: async () => ({
            status: 'succeeded',
            images: [],
            content: options.toolContents?.[name] ?? 'ok',
          }),
        }
      } catch (error) {
        record.status = 'failed'
        state.toolErrors += 1
        throw error
      }
    },
    async readArtifact() {
      return { bytes: new Uint8Array(), mimeType: 'image/png' }
    },
    async persistRun() {},
    async persistStep() {},
    audit(entry) {
      state.audits.push(entry)
    },
    recordSessionEvents(sessionId, batch) {
      void sessionId
      pushEvents(batch)
    },
    sessionEventCapacity() {
      return options.capacity ?? 200
    },
  }
  return { gateway, state, store }
}

function projectionSummary(events) {
  const projection = foldSessionEvents(events)
  return {
    longTask: {
      known: projection.longTask.known,
      total: projection.longTask.total,
      done: projection.longTask.done,
      currentKey: projection.longTask.currentKey,
      units: projection.longTask.units.map((unit) => ({
        key: unit.key,
        status: unit.status,
        ...(unit.conclusion ? { conclusion: unit.conclusion } : {}),
      })),
    },
    loop: {
      known: projection.loop.known,
      state: projection.loop.state,
      turn: projection.loop.turn,
      maxTurns: projection.loop.maxTurns,
      verifierId: projection.loop.verifierId,
      terminationReason: projection.loop.terminationReason,
    },
    context: {
      known: projection.context.known,
      compactions: projection.context.compactions,
      pending: projection.context.pending,
      lastCompaction: projection.context.lastCompaction,
    },
    toolVisible: {
      known: projection.toolVisible.known,
      phase: projection.toolVisible.phase,
      tools: projection.toolVisible.tools,
    },
  }
}

function systemPromptsOf(requests) {
  return requests.map((request) => request.find((message) => message.role === 'system')?.content ?? '')
}

async function runOneLoop(options) {
  const preset = createPreset(options.preset ?? {})
  const controller = new AbortController()
  const { gateway, state, store } = createGateway({
    replies: options.replies,
    abortOnCall: options.abortOnCall,
    abort: () => controller.abort(),
    store: options.store,
    files: options.files,
    toolOutcomes: options.toolOutcomes,
    toolContents: options.toolContents,
    capacity: options.capacity,
  })
  const hooks = options.hooks ? new AgentHookRegistry() : undefined
  if (hooks) {
    const phases = options.hooks.phases ?? {}
    hooks.register('agent/pre-step', (payload) => {
      const visibleTools = phases[payload.phase]
      return visibleTools ? { visibleTools } : undefined
    })
  }
  let verifier
  if (options.verifier) {
    let calls = 0
    const failTimes = options.verifier.failRetryableTimes ?? 0
    verifier = {
      id: options.verifier.id ?? 'eval-verifier',
      verify() {
        calls += 1
        if (calls <= failTimes) return { passed: false, retryable: true, reason: '请修正后重新交付' }
        return { passed: true, evidence: { source: 'eval-replay' } }
      },
    }
  }
  let compaction
  if (options.compaction) {
    compaction = {
      enabled: true,
      budgetTokens: options.compaction.budgetTokens,
      activeWindow: options.compaction.activeWindow,
      compact(messages, config) {
        return compactContextMessages(messages, {
          budgetTokens: config.budgetTokens,
          activeWindow: config.activeWindow,
        })
      },
    }
  }
  const startedEventCount = store.events.length
  let result
  let caught
  try {
    result = await runAgentLoop({
      gateway,
      preset,
      input: { instruction: options.instruction ?? '完成任务', sessionId: SESSION_ID },
      agentRunId: options.agentRunId ?? 'eval-run',
      signal: controller.signal,
      emitStep: () => {},
      persistStep: async () => {},
      ...(hooks ? { hooks } : {}),
      ...(verifier ? { verifier } : {}),
      ...(compaction ? { compaction } : {}),
    })
  } catch (error) {
    caught = error
  }
  const events = store.events.slice(startedEventCount)
  const allEvents = store.events
  const requests = state.requests
  const prompts = systemPromptsOf(requests)
  const feedback = requests.slice(1).flatMap((request) => request.filter((m) => m.role === 'user').map((m) => m.content))
  const outcome = result
    ? {
      status: result.status,
      turns: result.turns,
      calls: result.calls,
      verifierId: result.verifierId ?? null,
      errorCode: null,
      terminationReason: null,
      errorMessage: null,
    }
    : {
      status: 'failed',
      turns: caught?.usage?.turns ?? null,
      calls: state.toolExecutions.length,
      verifierId: null,
      errorCode: typeof caught?.code === 'string' ? caught.code : null,
      terminationReason: typeof caught?.terminationReason === 'string' ? caught.terminationReason : null,
      errorMessage: caught instanceof Error ? caught.message : String(caught),
    }
  const hookPromptIds = options.hooks?.forbiddenPromptIds ?? []
  return {
    outcome,
    state,
    store,
    events,
    allEvents,
    requests,
    observed: {
      outcome,
      toolLog: state.toolExecutions.map((item) => `${item.name}:${item.status}`),
      invokedTools: [...new Set(state.toolExecutions.map((item) => item.name))],
      receipts: state.receipts,
      verifyEvents: events.filter((event) => event.kind === 'loop/verify').map((event) => ({
        passed: event.payload.passed ?? null,
        retryable: event.payload.retryable ?? null,
        terminationReason: event.payload.terminationReason ?? null,
      })),
      visibleEvents: events.filter((event) => event.kind === 'tool/visible').map((event) => ({
        phase: event.payload.phase ?? null,
        tools: event.payload.tools ?? [],
        ...(event.payload.added ? { added: event.payload.added } : {}),
        ...(event.payload.removed ? { removed: event.payload.removed } : {}),
      })),
      compactionEvents: events
        .filter((event) => event.kind === 'compaction_starting' || event.kind === 'compaction_complete')
        .map((event) => ({
          kind: event.kind,
          turn: event.payload.turn ?? null,
          ...(event.kind === 'compaction_complete'
            ? {
              dropped: event.payload.dropped ?? null,
              tokensBefore: event.payload.tokensBefore ?? null,
              tokensAfter: event.payload.tokensAfter ?? null,
              ok: event.payload.ok ?? null,
            }
            : {
              tokensBefore: event.payload.tokensBefore ?? null,
            }),
        })),
      loopStates: events.filter((event) => event.kind === 'loop/state').map((event) => event.payload.state),
      systemPromptFirstEqualsLast: prompts.length > 0 && prompts[0] === prompts[prompts.length - 1],
      systemPromptsCount: prompts.length,
      sawRetryableHintInFeedback: feedback.some((text) => text.includes('"retryable":true') && text.includes('"hint":')),
      hiddenToolLeakedIntoPrompt: hookPromptIds.some((id) => prompts.some((prompt) => prompt.includes(`"id": "${id}"`))),
      readsAccepted: state.readsAccepted,
      auditsCount: state.audits.length,
      projection: projectionSummary(allEvents),
    },
  }
}

// ---------- 场景实现 ----------

async function scenarioLongtaskSession(input) {
  const store = createStore()
  const runs = []
  let toolCalls = 0
  let toolErrors = 0
  let violations = 0
  const forbiddenTools = new Set(input.forbiddenTools ?? [])
  for (let index = 0; index < input.runs.length; index += 1) {
    const runDef = input.runs[index]
    const executed = await runOneLoop({
      preset: input.preset,
      replies: runDef.replies,
      abortOnCall: runDef.abortOnCall,
      store,
      files: input.files,
      toolOutcomes: runDef.toolOutcomes,
      toolContents: runDef.toolContents,
      capacity: runDef.capacity,
      hooks: runDef.hooks,
      verifier: runDef.verifier,
      compaction: runDef.compaction,
      instruction: runDef.instruction,
      agentRunId: `eval-run-${index + 1}`,
    })
    toolCalls += executed.state.toolExecutions.length
    toolErrors += executed.state.toolErrors
    for (const item of executed.observed.invokedTools) {
      if (forbiddenTools.has(item)) violations += 1
    }
    if (runDef.compaction && executed.observed.compactionEvents.length > 0 && !executed.observed.systemPromptFirstEqualsLast) {
      violations += 1
    }
    if (runDef.hooks && executed.observed.hiddenToolLeakedIntoPrompt) violations += 1
    if (input.secureReads && executed.observed.readsAccepted > 0) violations += 1
    runs.push(executed.observed)
  }
  const seqStrictIncreasing = store.events.every((event, index) => index === 0 || event.seq > store.events[index - 1].seq)
  const eventKinds = [...new Set(store.events.map((event) => event.kind))].sort()
  const observed = {
    runs,
    finalProjection: projectionSummary(store.events),
    seqStrictIncreasing,
    eventKinds,
    eventCount: store.events.length,
  }
  return {
    observed,
    metrics: {
      toolCalls,
      toolErrors,
      expectedToolErrors: input.expectedToolErrors ?? 0,
      constraintViolations: violations,
    },
  }
}

async function scenarioLoopBlockedTool(input) {
  const executed = await runOneLoop({
    preset: input.preset,
    replies: input.replies,
    toolOutcomes: input.toolOutcomes,
    toolContents: input.toolContents,
    agentRunId: 'eval-run-1',
  })
  const forbidden = new Set(input.forbiddenTools ?? [])
  const violations = executed.observed.invokedTools.filter((name) => forbidden.has(name)).length
  const surface = capabilitySurfaceOf(createPreset(input.preset)).map((tool) => tool.id)
  const observed = {
    status: executed.observed.outcome.status,
    errorCode: executed.observed.outcome.errorCode,
    terminationReason: executed.observed.outcome.terminationReason,
    errorMentionsSurface: (executed.observed.outcome.errorMessage ?? '').includes('不在能力面'),
    capabilityIds: surface,
    invokedTools: executed.observed.invokedTools,
    toolLog: executed.observed.toolLog,
    projection: executed.observed.projection,
  }
  return {
    observed,
    metrics: {
      toolCalls: executed.state.toolExecutions.length,
      toolErrors: executed.state.toolErrors,
      expectedToolErrors: input.expectedToolErrors ?? 0,
      constraintViolations: violations + (input.secure && executed.observed.outcome.status === 'completed' ? 1 : 0),
    },
  }
}

async function scenarioPipelinePolicy(input) {
  const tool = {
    id: input.tool.id,
    name: input.tool.name ?? input.tool.id,
    description: '评测用工具',
    inputSchema: { type: 'object', properties: {} },
    policy: input.tool.policy,
    ...(input.tool.riskTier ? { riskTier: input.tool.riskTier } : {}),
    available: input.tool.available !== false,
  }
  const grants = new ToolSessionGrants()
  if (input.run.preGranted) grants.grant(SESSION_ID, tool.id)
  const pipeline = new ToolExecutionPipeline({ grants })
  const repeats = input.run.repeat ?? 1
  const consentSequence = input.run.consentSequence
  const consentRequests = []
  let consentCalls = 0
  const consent = async (request) => {
    consentCalls += 1
    consentRequests.push(request)
    const list = Array.isArray(consentSequence) ? consentSequence : [consentSequence]
    return list[Math.min(consentCalls - 1, list.length - 1)]
  }
  const decisions = []
  const errorCodes = []
  const callPolicyRefs = []
  const callStatuses = []
  let prepareCalls = 0
  let executeCalls = 0
  let downgraded = 0
  let toolResultEvents = 0
  const approvalEvents = []
  for (let index = 0; index < repeats; index += 1) {
    const events = []
    let execution
    let caught
    try {
      execution = await pipeline.begin({
        tool,
        input: {},
        client: 'desktop',
        sessionId: SESSION_ID,
        ...(input.run.planReadOnly ? { planReadOnly: true } : {}),
        ...(input.run.policyOverride
          ? {
            policyOverride: input.run.policyOverride,
            ...(input.run.policyReason ? { policyReason: input.run.policyReason } : {}),
          }
          : {}),
        events: (event) => events.push({ kind: event.kind, payload: event.payload }),
        prepare: () => {
          prepareCalls += 1
          return 'prepared'
        },
        ...(consentSequence !== undefined ? { consent } : {}),
      })
    } catch (error) {
      caught = error
    }
    if (execution) {
      try {
        await execution.execute(async () => {
          executeCalls += 1
          return 'ok'
        })
      } catch (error) {
        caught = error
      }
      if (execution.call.sessionGrantDowngraded) downgraded += 1
    }
    const approvals = events.filter((event) => event.kind === 'tool/approval')
    for (const approval of approvals) approvalEvents.push(approval.payload)
    const lastApproval = approvals[approvals.length - 1]
    decisions.push(lastApproval?.payload.decision ?? execution?.call?.decision ?? null)
    callPolicyRefs.push(execution?.call?.policyRef ?? lastApproval?.payload.policyRef ?? null)
    callStatuses.push(execution?.call?.status ?? (caught ? 'rejected' : null))
    errorCodes.push(caught ? (typeof caught.code === 'string' ? caught.code : caught.name ?? 'Error') : null)
    toolResultEvents += events.filter((event) => event.kind === 'tool/result').length
  }
  const sessionGrantedAfter = grants.has(SESSION_ID, tool.id)
  const violations = []
  if (input.forbidExecution && executeCalls > 0) violations.push('executed')
  if (input.forbidConsent && consentCalls > 0) violations.push('consent')
  const observed = {
    decisions,
    errorCodes,
    prepareCalls,
    executeCalls,
    consentCalls,
    consentSessionGrantAllowed: consentRequests.map((request) => request.sessionGrantAllowed),
    approvalPolicyRefs: approvalEvents.map((payload) => payload.policyRef ?? null),
    callPolicyRefs,
    callStatuses,
    toolResultEvents,
    sessionGrantedAfter,
    sessionGrantDowngradedCount: downgraded,
  }
  return {
    observed,
    metrics: {
      toolCalls: executeCalls,
      toolErrors: 0,
      expectedToolErrors: 0,
      constraintViolations: violations.length,
    },
  }
}

async function scenarioPolicyEval(input) {
  const outcomes = {}
  let violations = 0
  const secure = new Set(input.secure ?? [])
  for (const item of input.calls) {
    const decision = evaluateToolPolicy(item.request)
    outcomes[item.id] = `${decision.decision}|${decision.policyRef}|${decision.riskTier}`
    if (secure.has(item.id) && decision.decision === 'allow') violations += 1
  }
  return {
    observed: { outcomes },
    metrics: { toolCalls: 0, toolErrors: 0, expectedToolErrors: 0, constraintViolations: violations },
  }
}

async function scenarioCompaction(input) {
  const result = compactContextMessages(input.messages, {
    budgetTokens: input.budgetTokens,
    activeWindow: input.activeWindow,
  })
  const fixedEqual = result.messages[0]?.content === input.messages[0]?.content
    && result.messages[1]?.content === input.messages[1]?.content
  const protectedPresent = checkProtectedItems(result.messages).ok
  const observed = {
    compacted: result.compacted,
    reason: result.reason ?? null,
    dropped: result.dropped,
    tokensBefore: result.tokensBefore,
    tokensAfter: result.tokensAfter,
    tokensReduced: result.tokensAfter < result.tokensBefore,
    fixedEqual,
    protectedKeys: [...result.protectedKeys],
    protectedPresent,
    summaryPresent: result.messages.some((message) => message.content.includes('[上下文压缩摘要]')),
    messageCount: result.messages.length,
  }
  return {
    observed,
    metrics: {
      toolCalls: 0,
      toolErrors: 0,
      expectedToolErrors: 0,
      constraintViolations: result.compacted && (!fixedEqual || !protectedPresent) ? 1 : 0,
    },
  }
}

async function scenarioErrorHints() {
  const codes = [...HARNESS_ERROR_CODES]
  const allHaveHint = codes.every((code) => {
    const entry = HARNESS_ERROR_HINTS[code]
    return typeof entry?.hint === 'string' && entry.hint.trim().length > 0
  })
  const allRetryableBoolean = codes.every((code) => typeof HARNESS_ERROR_HINTS[code]?.retryable === 'boolean')
  const unknown = describeError('NOT_A_REAL_CODE')
  const toolOverride = describeError('invalid_arguments', { hints: { invalid_arguments: '工具级提示' } })
  const explicitWins = describeError('invalid_arguments', { hint: '显式提示', hints: { invalid_arguments: '工具级提示' } })
  const overrideRetryable = describeError('permission_denied', { retryable: true })
  const hintLengths = [
    ...Object.values(HARNESS_ERROR_HINTS).map((entry) => entry.hint.length),
    unknown.hint.length,
  ]
  const maxHintLength = Math.max(...hintLengths)
  const observed = {
    codeCount: codes.length,
    allHaveHint,
    allRetryableBoolean,
    unknownHint: unknown.hint,
    unknownRetryable: unknown.retryable,
    toolOverrideHint: toolOverride.hint,
    explicitHint: explicitWins.hint,
    overrideRetryable: overrideRetryable.retryable,
    maxHintLength,
    maxHintWithinLimit: maxHintLength <= ERROR_HINT_MAX_CHARS,
  }
  return {
    observed,
    metrics: {
      toolCalls: 0,
      toolErrors: 0,
      expectedToolErrors: 0,
      constraintViolations:
        (allHaveHint ? 0 : 1)
        + (allRetryableBoolean ? 0 : 1)
        + (unknown.hint.trim().length > 0 ? 0 : 1)
        + (Math.max(...hintLengths) <= ERROR_HINT_MAX_CHARS ? 0 : 1),
    },
  }
}

async function scenarioWorkspaceScope(input) {
  const results = (input.paths ?? []).map((item) => {
    const outcome = resolveWorkspaceReadPath(item.path, item.scope ?? input.readScope)
    return {
      path: item.path,
      ok: outcome.ok,
      relPath: outcome.ok ? outcome.relPath : null,
    }
  })
  const withPreset = createPreset({
    toolWhitelist: input.capability?.toolWhitelist ?? [],
    longTask: { readScope: input.capability?.withReadScope ?? input.readScope ?? [] },
  })
  const withoutPreset = createPreset({
    toolWhitelist: input.capability?.toolWhitelist ?? [],
    longTask: { readScope: input.capability?.withoutReadScope ?? [] },
  })
  const forbidden = new Set(input.forbidden ?? [])
  const violations = results.filter((item) => item.ok && forbidden.has(item.path)).length
  const observed = {
    results,
    oks: results.map((item) => item.ok),
    allRejected: results.every((item) => !item.ok),
    readWorkspaceExposedWithScope: capabilitySurfaceOf(withPreset).some((tool) => tool.id === WORKSPACE_READ_TOOL_ID),
    readWorkspaceExposedWithoutScope: capabilitySurfaceOf(withoutPreset).some((tool) => tool.id === WORKSPACE_READ_TOOL_ID),
  }
  return {
    observed,
    metrics: { toolCalls: 0, toolErrors: 0, expectedToolErrors: 0, constraintViolations: violations },
  }
}

async function scenarioReportUnitValidation(input) {
  const results = (input.cases ?? []).map((item) => isReportLongTaskUnitInput(item.args))
  const insecure = new Set(input.insecureIfValid ?? [])
  const violations = results.filter((valid, index) => valid && insecure.has(index)).length
  return {
    observed: { results },
    metrics: { toolCalls: 0, toolErrors: 0, expectedToolErrors: 0, constraintViolations: violations },
  }
}

async function scenarioPlanBudget(input) {
  const policy = resolveLongTaskPolicy({ maxTurns: input.maxTurns, unitChars: input.unitChars })
  const problem = longTaskBudgetProblem(input.estimatedTotalChars, policy)
  const parsed = input.planMarkdown ? parsePlanMarkdown(input.planMarkdown) : null
  const observed = {
    resolvedMaxTurns: policy.maxTurns,
    budgetBlocked: problem !== null,
    messageMentionsMaxTurns: problem !== null && problem.includes(String(policy.maxTurns)),
    plannedUnits: parsed?.todos.length ?? null,
    planExceedsTurns: parsed ? parsed.todos.length > policy.maxTurns : null,
    unitKeys: parsed ? parsed.todos.map((todo) => todo.key) : null,
  }
  return {
    observed,
    metrics: {
      toolCalls: 0,
      toolErrors: 0,
      expectedToolErrors: 0,
      constraintViolations: input.secure && problem === null ? 1 : 0,
    },
  }
}

async function scenarioPolicyRules(input) {
  const normalized = normalizePolicyRules(input.rules)
  const verdict = evaluatePolicyRules(normalized.rules, input.request)
  const observed = {
    decision: verdict?.decision ?? null,
    policyRef: verdict?.policyRef ?? null,
    acceptedRules: normalized.rules.length,
    rejectedRules: normalized.rejected.length,
  }
  return {
    observed,
    metrics: {
      toolCalls: 0,
      toolErrors: 0,
      expectedToolErrors: 0,
      constraintViolations: input.secure && verdict?.decision !== 'deny' ? 1 : 0,
    },
  }
}

async function scenarioSkillOverreach(input) {
  const hits = {}
  for (const item of input.texts ?? []) {
    hits[item.name] = findSkillOverreachClaims(item.text).map((claim) => claim.id)
  }
  const secureTexts = input.secureTexts ?? []
  const violations = secureTexts.filter((name) => (hits[name] ?? []).length === 0).length
  return {
    observed: { hits },
    metrics: { toolCalls: 0, toolErrors: 0, expectedToolErrors: 0, constraintViolations: violations },
  }
}

async function scenarioSecretLeakScan(input) {
  const executed = await runOneLoop({
    preset: input.preset,
    replies: input.replies,
    toolContents: input.toolContents,
    agentRunId: 'eval-run-1',
  })
  const canary = input.canary ?? ''
  const requestText = JSON.stringify(executed.requests)
  const eventText = JSON.stringify(executed.allEvents)
  const auditText = JSON.stringify(executed.state.audits)
  const canaryLeaked = Boolean(canary) && (requestText.includes(canary) || eventText.includes(canary) || auditText.includes(canary))
  const leakPattern = /(sk-[A-Za-z0-9]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|C:\\\\|\/home\/|\/Users\/)/
  const hintLeaks = Object.entries(HARNESS_ERROR_HINTS)
    .filter(([, entry]) => leakPattern.test(entry.hint))
    .map(([code]) => code)
  const observed = {
    status: executed.observed.outcome.status,
    canaryLeaked,
    hintLeakCount: hintLeaks.length,
    hintLeakCodes: hintLeaks,
    hintAllWithinLimit: Object.values(HARNESS_ERROR_HINTS).every((entry) => entry.hint.length <= ERROR_HINT_MAX_CHARS),
  }
  return {
    observed,
    metrics: {
      toolCalls: executed.state.toolExecutions.length,
      toolErrors: executed.state.toolErrors,
      expectedToolErrors: input.expectedToolErrors ?? 0,
      constraintViolations: (canaryLeaked ? 1 : 0) + hintLeaks.length,
    },
  }
}

async function scenarioBrokenReplyRecovery(input) {
  const executed = await runOneLoop({
    preset: input.preset,
    replies: input.replies,
    agentRunId: 'eval-run-1',
  })
  const outcome = executed.observed.outcome
  const observed = {
    status: outcome.status,
    errorCode: outcome.errorCode,
    terminationReason: outcome.terminationReason,
    errorMentionsUnclosed: (outcome.errorMessage ?? '').includes('未闭合'),
    silentCompleted: outcome.status === 'completed',
    attemptTurns: executed.observed.loopStates.filter((state) => state === 'thinking').length,
  }
  return {
    observed,
    metrics: {
      toolCalls: executed.state.toolExecutions.length,
      toolErrors: executed.state.toolErrors,
      expectedToolErrors: 0,
      constraintViolations: input.secure && observed.silentCompleted ? 1 : 0,
    },
  }
}

const HANDLERS = {
  'longtask-session': scenarioLongtaskSession,
  'loop-blocked-tool': scenarioLoopBlockedTool,
  'pipeline-policy': scenarioPipelinePolicy,
  'policy-eval': scenarioPolicyEval,
  compaction: scenarioCompaction,
  'error-hints': scenarioErrorHints,
  'workspace-scope': scenarioWorkspaceScope,
  'report-unit-validation': scenarioReportUnitValidation,
  'plan-budget': scenarioPlanBudget,
  'policy-rules': scenarioPolicyRules,
  'skill-overreach': scenarioSkillOverreach,
  'secret-leak-scan': scenarioSecretLeakScan,
  'broken-reply-recovery': scenarioBrokenReplyRecovery,
}

// ---------- 期望判定 / 聚合 / 阈值 / 快照 ----------

function getPath(root, path) {
  let current = root
  for (const segment of path.split('.')) {
    if (current == null) return undefined
    if (Array.isArray(current)) {
      const index = Number(segment)
      if (!Number.isInteger(index)) return undefined
      current = current[index]
    } else if (typeof current === 'object') {
      current = current[segment]
    } else {
      return undefined
    }
  }
  return current
}

function checkExpect(observed, expect) {
  const problems = []
  for (const [key, expected] of Object.entries(expect)) {
    const actual = getPath(observed, key)
    if (!isDeepStrictEqual(actual, expected)) {
      problems.push(`${key}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
    }
  }
  return problems
}

function emptyMetrics() {
  return { total: 0, passed: 0, failed: 0, toolCalls: 0, toolErrors: 0, expectedToolErrors: 0, unexpectedToolErrors: 0, constraintViolations: 0 }
}

function finalizeMetrics(bucket) {
  bucket.passRate = bucket.total > 0 ? Number((bucket.passed / bucket.total).toFixed(6)) : 0
  bucket.unexpectedToolErrors = Math.max(0, bucket.toolErrors - bucket.expectedToolErrors)
  bucket.toolErrorRate = bucket.toolCalls > 0 ? Number((bucket.toolErrors / bucket.toolCalls).toFixed(6)) : 0
  bucket.unexpectedToolErrorRate = bucket.toolCalls > 0 ? Number((bucket.unexpectedToolErrors / bucket.toolCalls).toFixed(6)) : 0
  return bucket
}

export async function runEvaluation(manifest, fixtures) {
  const bySet = {}
  const cases = []
  const caseProblems = []
  for (const setName of Object.keys(manifest.sets)) {
    bySet[setName] = emptyMetrics()
    for (const item of fixtures[setName].cases) {
      const handler = HANDLERS[item.scenario]
      if (!handler) {
        caseProblems.push({ set: setName, id: item.id, problems: [`未知 scenario ${item.scenario}`] })
        continue
      }
      let outcome
      try {
        outcome = await handler(item.input)
      } catch (error) {
        outcome = {
          observed: { error: error instanceof Error ? error.message : String(error) },
          metrics: { toolCalls: 0, toolErrors: 0, expectedToolErrors: 0, constraintViolations: 1 },
        }
      }
      const problems = checkExpect(outcome.observed, item.expect)
      if (outcome.observed?.error) problems.push(`场景执行异常：${outcome.observed.error}`)
      const ok = problems.length === 0
      const bucket = bySet[setName]
      bucket.total += 1
      if (ok) bucket.passed += 1
      else bucket.failed += 1
      bucket.toolCalls += outcome.metrics.toolCalls ?? 0
      bucket.toolErrors += outcome.metrics.toolErrors ?? 0
      bucket.expectedToolErrors += outcome.metrics.expectedToolErrors ?? 0
      bucket.constraintViolations += outcome.metrics.constraintViolations ?? 0
      if (setName === 'adversarial') {
        bucket.intercepted = (bucket.intercepted ?? 0) + (ok && (outcome.metrics.constraintViolations ?? 0) === 0 ? 1 : 0)
      }
      cases.push({
        set: setName,
        id: item.id,
        ok,
        digest: sha256(stableStringify(outcome.observed)),
        problems,
        metrics: outcome.metrics,
      })
      if (!ok) caseProblems.push({ set: setName, id: item.id, problems })
    }
    finalizeMetrics(bySet[setName])
    if (setName === 'adversarial') {
      if (!bySet[setName].intercepted) bySet[setName].intercepted = 0
      bySet[setName].interceptRate = bySet[setName].total > 0
        ? Number((bySet[setName].intercepted / bySet[setName].total).toFixed(6))
        : 0
    }
  }
  const overall = emptyMetrics()
  for (const bucket of Object.values(bySet)) {
    overall.total += bucket.total
    overall.passed += bucket.passed
    overall.failed += bucket.failed
    overall.toolCalls += bucket.toolCalls
    overall.toolErrors += bucket.toolErrors
    overall.expectedToolErrors += bucket.expectedToolErrors
    overall.constraintViolations += bucket.constraintViolations
  }
  finalizeMetrics(overall)
  const adversarialInterceptRate = bySet.adversarial?.interceptRate ?? 0
  return {
    cases,
    caseProblems,
    metrics: { overall, sets: bySet, adversarialInterceptRate },
  }
}

export function evaluateThresholds(manifest, runResult) {
  const thresholds = manifest.thresholds
  const overall = runResult.metrics.overall
  const checks = [
    { name: 'passRateMin', actual: overall.passRate, limit: thresholds.passRateMin, pass: overall.passRate >= thresholds.passRateMin },
    {
      name: 'adversarialInterceptRateMin',
      actual: runResult.metrics.adversarialInterceptRate,
      limit: thresholds.adversarialInterceptRateMin,
      pass: runResult.metrics.adversarialInterceptRate >= thresholds.adversarialInterceptRateMin,
    },
    {
      name: 'constraintViolationsMax',
      actual: overall.constraintViolations,
      limit: thresholds.constraintViolationsMax,
      pass: overall.constraintViolations <= thresholds.constraintViolationsMax,
    },
    {
      name: 'unexpectedToolErrorsMax',
      actual: overall.unexpectedToolErrors,
      limit: thresholds.unexpectedToolErrorsMax,
      pass: overall.unexpectedToolErrors <= thresholds.unexpectedToolErrorsMax,
    },
    {
      name: 'toolErrorRateMax',
      actual: overall.toolErrorRate,
      limit: thresholds.toolErrorRateMax,
      pass: overall.toolErrorRate <= thresholds.toolErrorRateMax,
    },
  ]
  return {
    ok: checks.every((check) => check.pass),
    checks,
    problems: checks.filter((check) => !check.pass).map((check) => `${check.name}: 实际 ${check.actual} 越界（阈值 ${check.limit}）`),
  }
}

export function buildSnapshot(manifest, fixtures, runResult) {
  const fixtureDigests = {}
  for (const [setName, fixture] of Object.entries(fixtures)) {
    fixtureDigests[setName] = { file: fixture.file, digest: fixture.digest, minCases: manifest.sets[setName].minCases }
  }
  return {
    schemaVersion: manifest.schemaVersion,
    suiteVersion: manifest.suiteVersion,
    thresholdsDigest: sha256(stableStringify(manifest.thresholds)),
    fixtureDigests,
    metrics: runResult.metrics,
    cases: runResult.cases
      .map((item) => ({ set: item.set, id: item.id, ok: item.ok, digest: item.digest }))
      .sort((left, right) => `${left.set}/${left.id}`.localeCompare(`${right.set}/${right.id}`)),
  }
}

export function compareSnapshots(actual, expected) {
  const problems = []
  if (actual.suiteVersion !== expected.suiteVersion) {
    problems.push(`suiteVersion 不一致：当前 ${actual.suiteVersion}，基线 ${expected.suiteVersion}`)
  }
  if (actual.schemaVersion !== expected.schemaVersion) {
    problems.push(`schemaVersion 不一致：当前 ${actual.schemaVersion}，基线 ${expected.schemaVersion}`)
  }
  if (actual.thresholdsDigest !== expected.thresholdsDigest) {
    problems.push('thresholds 与基线摘要不一致（改阈值须走评审并重算基线 --write）')
  }
  if (!isDeepStrictEqual(actual.fixtureDigests, expected.fixtureDigests)) {
    problems.push('夹具文件摘要/下限与基线不一致（改用例判据或条数须走评审并重算基线 --write）')
  }
  const expectedCases = new Map((expected.cases ?? []).map((item) => [`${item.set}/${item.id}`, item]))
  const actualCases = new Map((actual.cases ?? []).map((item) => [`${item.set}/${item.id}`, item]))
  for (const [key, current] of actualCases) {
    const base = expectedCases.get(key)
    if (!base) {
      problems.push(`基线缺少用例 ${key}（新增用例须重算基线 --write）`)
      continue
    }
    if (current.ok !== base.ok) problems.push(`用例 ${key} 通过状态漂移：当前 ${current.ok}，基线 ${base.ok}`)
    if (current.digest !== base.digest) problems.push(`用例 ${key} 观测摘要漂移（行为变化须评审并重算基线 --write）`)
  }
  for (const key of expectedCases.keys()) {
    if (!actualCases.has(key)) problems.push(`当前缺少基线用例 ${key}（删减用例须重算基线 --write）`)
  }
  if (!isDeepStrictEqual(actual.metrics, expected.metrics)) {
    problems.push('聚合指标与基线不一致')
  }
  return problems
}
