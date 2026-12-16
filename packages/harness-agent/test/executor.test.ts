import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import type { AgentRunInput } from '@soforge/harness-protocol'
import { AgentExecutor, isActive, renderTemplate, resolvePath } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import { AgentError, type AgentGateway, type AgentPreset } from '../src/preset.ts'

/**
 * 1093 I-06：执行器只保留运行期自主循环——旧静态计划驱动器（`legacyPlan`/`legacyGate`）
 * 已随档位轴退场。本文件钉住执行器**与计划无关**的既有契约：
 * 输入校验、账号策略、归属、排队/限额/取消、确认与续跑入口的显式拒绝，以及纯工具函数。
 * 循环语义本身由 `loop.test.ts` 覆盖。
 */

const USER = 'user-1'
const allowPolicy = { assertCanRun() {} }

function makePreset(): AgentPreset {
  return {
    descriptor: {
      presetId: 'agent-test',
      name: '测试智能体',
      version: '1.0.0',
      capabilities: ['skills.invoke'],
      available: true,
      skillScope: ['t2i'],
      toolWhitelist: ['image.t2i'],
      // 1095 A1（方案 ②）的夹具形状保留：描述符从不声明 `inputModes`（形态轴自 1114 D-01 起整体退场）
      skillBindings: [{ skillId: 't2i', toolId: 'image.t2i', responsibilities: ['main-visual'] }],
      plan: [{ key: 'build', kind: 'llm', title: '生成' }],
    },
    steps: [{ kind: 'llm', key: 'build', title: '生成', instruction: '写一个提示词' }],
  }
}

/** 受控网关：循环默认「零调用完成」；`hang` 用于占住并发槽 */
function makeGateway(options: { hang?: boolean; user?: string } = {}) {
  let currentUser = options.user ?? USER
  let llmCalls = 0
  const gateway: AgentGateway = {
    currentUser: () => currentUser,
    async completeText(_messages, signal) {
      llmCalls += 1
      if (options.hang) {
        await new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
        })
      }
      return { text: '{"calls":[]}' }
    },
    async invokeSkill() {
      throw new AgentError('execution_failed', '测试桩不调用技能')
    },
    async readArtifact() {
      return { bytes: new Uint8Array(), mimeType: 'image/png' }
    },
    async persistRun() {},
    async persistStep() {},
    async callTool() {
      throw new AgentError('TOOL_UNKNOWN', '测试桩不调用工具')
    },
    audit() {},
  }
  return {
    gateway,
    llmCalls: () => llmCalls,
    switchUser: (next: string) => {
      currentUser = next
    },
  }
}

function executorOf(gateway: AgentGateway, preset: AgentPreset = makePreset()) {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [preset] })
  return new AgentExecutor({ gateway, registry, policy: allowPolicy })
}

async function waitFor(predicate: () => boolean, label: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`等待超时：${label}`)
}

/**
 * 1114 D-01 改判（原句：「输入校验：未知形态与空分析文本在执行前被拒绝」，三条断言分别拒
 * `mode: 'minimal'`／`{ mode: 'analyze', chapterText: '   ' }`／`mode: 'extract'`）。
 * 形态轴退场后执行器不再认「形态」这一维：表外值无处可拒、analyze 的空资料判空也随声明表一起删除。
 * 仍然成立的是「空载荷在执行前被拒」这一半——它换由描述符的 `payloadRequired` 承载（1106 AUTH-2）。
 */
test('输入校验：载荷位为空时在执行前被拒，历史形态值携带即被忽略', () => {
  const { gateway } = makeGateway()
  const base = makePreset()
  const preset: AgentPreset = { ...base, descriptor: { ...base.descriptor, payloadRequired: true } }
  const executor = executorOf(gateway, preset)
  assert.throws(
    () => executor.run({ presetId: 'agent-test', input: { chapterText: '   ' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
  assert.throws(
    () => executor.run({ presetId: 'agent-test', input: {} }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
  // 历史 input_json 里残留的 mode 键：读侧零消费，携带它不得改变判定结果
  const legacy = { instruction: '写一句卖点', mode: 'analyze' } as unknown as AgentRunInput
  const withLegacy = executor.run({ presetId: 'agent-test', input: legacy }, 'desktop')
  assert.equal(isActive(withLegacy.status), true)
})

/**
 * 1095 A1（方案 ②）的 `descriptor.inputModes` 白名单在 1114 之后仍然不在描述符上；本用例保留
 * 「两枚文本位都能起运行」这一半，形态字段本身已随轴退场（原句两条 `mode:` 实参已删）。
 */
test('回归：两枚文本位各自都能起运行，且描述符不带形态白名单', () => {
  const { gateway } = makeGateway()
  const preset = makePreset()
  assert.equal('inputModes' in preset.descriptor, false)
  const executor = executorOf(gateway, preset)
  const create = executor.run({ presetId: 'agent-test', input: { instruction: '写一句卖点' } }, 'desktop')
  const analyze = executor.run({ presetId: 'agent-test', input: { chapterText: '一段资料' } }, 'desktop')
  // 第二枚只会被同账号并发槽排到 queued（不是被白名单拒），两枚都必须进入运行
  assert.equal(isActive(create.status), true)
  assert.equal(isActive(analyze.status), true)
})

/**
 * 原句：「A1 回归（方案 ②）：表外形态报『该输入形态未被声明表认领』，与预设无关」——四条 `mode`
 * 表外值逐个断拒。1114 D-01 撤掉形态轴后这里没有可拒之物，改用**符号退场锁**：包与宿主源码里
 * 不得再出现声明表／元组／`input.mode` 三类标识符（否则「定义了但没挂上」会以旧字面残留的形式复现）。
 */
test('形态轴符号退场锁：包源码内不再有声明表、协议元组或 input.mode', () => {
  const files = ['executor.ts', 'loop.ts', 'preset.ts', 'identity.ts', 'identity-runtime.ts', 'free-create-chain.ts', 'tools/dispatch-tools.ts']
  const offenders = files
    .filter((name) =>
      /AGENT_RUN_MODES|AgentRunInputMode|agentRunModeSpecOf|AGENT_RUN_MODE_SPECS|agentRunModeTableProblem|input\.mode\b/.test(
        readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8'),
      ),
    )
  assert.deepEqual(offenders, [], `形态轴符号残留: ${offenders.join(', ')}`)
  assert.equal(existsSync(new URL('../src/run-modes.ts', import.meta.url)), false, 'run-modes.ts 应已整件退场')
});

test('账号策略拒绝发生在创建运行之前，不触达网关', () => {
  const { gateway } = makeGateway()
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset()] })
  const executor = new AgentExecutor({
    gateway,
    registry,
    policy: {
      assertCanRun() {
        throw new AgentError('forbidden', '账号无许可')
      },
    },
  })
  assert.throws(
    () => executor.run({ presetId: 'agent-test', input: {instruction: 'x' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  assert.equal(executor.list().agents.length, 1)
})

test('归属：他人看不到运行；同账号第二个运行进入队列并带位次', async () => {
  const { gateway, switchUser } = makeGateway({ hang: true })
  const executor = executorOf(gateway)
  const first = executor.run({ presetId: 'agent-test', input: {instruction: 'a' } }, 'desktop')
  await waitFor(() => executor.getRun(first.agentRunId).status === 'running', '首个运行进入 running')

  const second = executor.run({ presetId: 'agent-test', input: {instruction: 'b' } }, 'desktop')
  assert.equal(second.status, 'queued')
  assert.equal(executor.getRun(second.agentRunId).queuePosition, 1)

  switchUser('user-2')
  assert.throws(
    () => executor.getRun(first.agentRunId),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  // 他人账号也不能取消该运行；切回本人才能收尾
  await assert.rejects(
    () => executor.cancelRun(first.agentRunId),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  switchUser(USER)
  await executor.cancelRun(first.agentRunId)
})

test('队列限额：占槽后最多再排 3 个，第 5 个按 run_limit 拒绝', async () => {
  const { gateway } = makeGateway({ hang: true })
  const executor = executorOf(gateway)
  const first = executor.run({ presetId: 'agent-test', input: {instruction: 'a' } }, 'desktop')
  await waitFor(() => executor.getRun(first.agentRunId).status === 'running', '首个运行进入 running')
  for (let index = 0; index < 3; index += 1) {
    const queued = executor.run({ presetId: 'agent-test', input: {instruction: `q${index}` } }, 'desktop')
    assert.equal(queued.status, 'queued')
  }
  assert.throws(
    () => executor.run({ presetId: 'agent-test', input: {instruction: 'overflow' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'run_limit',
  )
  await executor.cancelRun(first.agentRunId)
})

test('取消排队中的运行会出队且不执行', async () => {
  const { gateway, llmCalls } = makeGateway({ hang: true })
  const executor = executorOf(gateway)
  const first = executor.run({ presetId: 'agent-test', input: {instruction: 'a' } }, 'desktop')
  await waitFor(() => executor.getRun(first.agentRunId).status === 'running', '首个运行进入 running')
  const queued = executor.run({ presetId: 'agent-test', input: {instruction: 'b' } }, 'desktop')
  const cancelled = await executor.cancelRun(queued.agentRunId)
  assert.equal(cancelled.status, 'cancelled')
  assert.equal(llmCalls(), 1)
  await executor.cancelRun(first.agentRunId)
})

test('确认门与续跑入口：自主循环没有静态步骤，两者一律按参数非法拒绝', async () => {
  const { gateway } = makeGateway()
  const executor = executorOf(gateway)
  const run = executor.run({ presetId: 'agent-test', input: {instruction: 'x' } }, 'desktop')
  await waitFor(() => executor.getRun(run.agentRunId).status === 'succeeded', '运行完成')
  await assert.rejects(
    () => executor.confirmGate(run.agentRunId, 'approve'),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
  await assert.rejects(
    () => executor.resumeRun(run.agentRunId),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
})

test('isActive 只认排队与运行中', () => {
  assert.equal(isActive('queued'), true)
  assert.equal(isActive('running'), true)
  assert.equal(isActive('awaiting-confirmation'), false)
  assert.equal(isActive('succeeded'), false)
  assert.equal(isActive('failed'), false)
  assert.equal(isActive('cancelled'), false)
})

test('路径解析与模板渲染', () => {
  const context = {
    input: { chapterText: '章节', count: 2 },
    stepOutputs: {
      portrait: { images: [{ url: '/a.png' }] },
      analyze: { race: '人族' },
    },
  }
  assert.equal(resolvePath(context, 'input.chapterText'), '章节')
  assert.equal(resolvePath(context, 'stepOutputs.portrait.images[0].url'), undefined)
  assert.equal(resolvePath(context, 'steps.portrait.images[0].url'), '/a.png')
  assert.equal(resolvePath(context, 'steps.missing.deep'), undefined)
  assert.equal(renderTemplate('种族：{{steps.analyze.race}} / {{input.count}}', context), '种族：人族 / 2')
  assert.equal(renderTemplate('缺失：{{steps.none.x}}!', context), '缺失：!')
})

/** 1094 Q-19 / P-1：`?? 兜底文案` 是本包占位符的显式「无值」出口（空串与缺失同形） */
test('模板兜底：?? 文案在缺值与空串时生效，无兜底的旧写法仍返回空串', () => {
  const context = {
    input: { chapterText: '章节', empty: '' },
    stepOutputs: { extract: { parsed: '已提取' } },
  }
  assert.equal(renderTemplate('{{steps.extract.parsed ?? 未执行}}', context), '已提取')
  assert.equal(renderTemplate('{{steps.none.parsed ?? 未执行}}', context), '未执行')
  assert.equal(renderTemplate('{{input.empty ?? 未填写}}', context), '未填写')
  assert.equal(renderTemplate('{{input.chapterText ?? 未填写}}', context), '章节')
  assert.equal(renderTemplate('[{{input.empty}}]', context), '[]')
})

/** 1106 DISPATCH-P C3：父子关系经快照 `parentRunId` 进持久化三元组；内存归因位与深度判据仍在 */
test('1106 DISPATCH-P C3：带父调起的快照写 parentRunId，顶层运行不出键；persistRun 三元组签名未变', async () => {
  const { gateway } = makeGateway()
  const persisted: Array<{ snapshot: { agentRunId: string; parentRunId?: string } }> = []
  gateway.persistRun = async (record) => {
    persisted.push({ snapshot: { ...record.snapshot } })
  }
  const executor = executorOf(gateway)
  const top = executor.run({ presetId: 'agent-test', input: {instruction: '顶层' } }, 'desktop')
  assert.equal('parentRunId' in top, false)
  const child = executor.run(
    { presetId: 'agent-test', input: {instruction: '子' }, dispatchedByRunId: top.agentRunId },
    'agent',
  )
  assert.equal(child.parentRunId, top.agentRunId)
  assert.equal('dispatchedByRunId' in child, false)
  const persistedTop = persisted.find((item) => item.snapshot.agentRunId === top.agentRunId)
  assert.equal('parentRunId' in persistedTop!.snapshot, false)
  const persistedChild = persisted.find((item) => item.snapshot.agentRunId === child.agentRunId)
  assert.equal(persistedChild?.snapshot.parentRunId, top.agentRunId)
  await waitFor(() => executor.getRun(child.agentRunId).status === 'succeeded', '子运行完成')
  await executor.dispose()

  const presetSource = readFileSync(new URL('../src/preset.ts', import.meta.url), 'utf8')
  assert.ok(
    presetSource.includes("persistRun(record: Pick<AgentRunRecord, 'snapshot' | 'userId' | 'input'>): Promise<void>"),
  )
  const executorSource = readFileSync(new URL('../src/executor.ts', import.meta.url), 'utf8')
  assert.ok(executorSource.includes('...(params.dispatchedByRunId ? { dispatchedByRunId: params.dispatchedByRunId } : {})'))
})
