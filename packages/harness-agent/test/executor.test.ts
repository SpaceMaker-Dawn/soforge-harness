import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import type { AgentRunInput } from '@soforge/harness-protocol'
import { AgentExecutor, isActive, renderTemplate, resolvePath } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import { RunScheduler } from '../src/run-scheduler.ts'
import { AgentError, type AgentGateway, type AgentPreset } from '../src/preset.ts'
import { schedulerOf } from './run-runtime.ts'

/**
 * 1127（1119 D-03）：执行器拆为「runner + RunScheduler」后，本文件钉住**与计划无关**的既有契约：
 * 输入校验、账号策略、归属、排队/限额/取消、确认与续跑入口的显式拒绝，以及纯工具函数。
 * 队列/占用槽/确认门已迁 `run-scheduler.ts`（`ctx.runs`）；`run-scheduler.test.ts` 另做 10 条迁移对照。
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

function executorOf(gateway: AgentGateway, preset: AgentPreset = makePreset()): RunScheduler {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [preset] })
  return schedulerOf(gateway, registry, allowPolicy)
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
    () => executor.submit({ presetId: 'agent-test', input: { chapterText: '   ' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
  assert.throws(
    () => executor.submit({ presetId: 'agent-test', input: {} }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
  // 历史 input_json 里残留的 mode 键：读侧零消费，携带它不得改变判定结果
  const legacy = { instruction: '写一句卖点', mode: 'analyze' } as unknown as AgentRunInput
  const withLegacy = executor.submit({ presetId: 'agent-test', input: legacy }, 'desktop')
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
  const create = executor.submit({ presetId: 'agent-test', input: { instruction: '写一句卖点' } }, 'desktop')
  const analyze = executor.submit({ presetId: 'agent-test', input: { chapterText: '一段资料' } }, 'desktop')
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
  const files = ['executor.ts', 'loop.ts', 'preset.ts', 'identity.ts', 'identity-runtime.ts', 'free-create-chain.ts', 'run-scheduler.ts']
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
  const scheduler = schedulerOf(gateway, registry, {
    assertCanRun() {
      throw new AgentError('forbidden', '账号无许可')
    },
  })
  assert.throws(
    () => scheduler.submit({ presetId: 'agent-test', input: {instruction: 'x' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  assert.equal(new AgentExecutor({ gateway, registry }).list().agents.length, 1)
})

test('归属：他人看不到运行；同账号第二个运行进入队列并带位次', async () => {
  const { gateway, switchUser } = makeGateway({ hang: true })
  const executor = executorOf(gateway)
  const first = executor.submit({ presetId: 'agent-test', input: {instruction: 'a' } }, 'desktop')
  await waitFor(() => executor.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')

  const second = executor.submit({ presetId: 'agent-test', input: {instruction: 'b' } }, 'desktop')
  assert.equal(second.status, 'queued')
  assert.equal(executor.get(USER, second.agentRunId).queuePosition, 1)

  // 调度器按传入 userId 校验归属（宿主 IPC 传 authStore.currentUserId() ?? ''）
  assert.throws(
    () => executor.get('user-2', first.agentRunId),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  // 他人账号也不能取消该运行；切回本人才能收尾
  await assert.rejects(
    () => executor.cancel('user-2', first.agentRunId),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  switchUser(USER)
  await executor.cancel(USER, first.agentRunId)
})

test('队列限额：占槽后最多再排 3 个，第 5 个按 run_limit 拒绝', async () => {
  const { gateway } = makeGateway({ hang: true })
  const executor = executorOf(gateway)
  const first = executor.submit({ presetId: 'agent-test', input: {instruction: 'a' } }, 'desktop')
  await waitFor(() => executor.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')
  for (let index = 0; index < 3; index += 1) {
    const queued = executor.submit({ presetId: 'agent-test', input: {instruction: `q${index}` } }, 'desktop')
    assert.equal(queued.status, 'queued')
  }
  assert.throws(
    () => executor.submit({ presetId: 'agent-test', input: {instruction: 'overflow' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'run_limit',
  )
  await executor.cancel(USER, first.agentRunId)
})

test('取消排队中的运行会出队且不执行', async () => {
  const { gateway, llmCalls } = makeGateway({ hang: true })
  const executor = executorOf(gateway)
  const first = executor.submit({ presetId: 'agent-test', input: {instruction: 'a' } }, 'desktop')
  await waitFor(() => executor.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')
  const queued = executor.submit({ presetId: 'agent-test', input: {instruction: 'b' } }, 'desktop')
  const cancelled = await executor.cancel(USER, queued.agentRunId)
  assert.equal(cancelled.status, 'cancelled')
  assert.equal(llmCalls(), 1)
  await executor.cancel(USER, first.agentRunId)
})

test('确认门与续跑入口：自主循环没有静态步骤，两者一律按参数非法拒绝', async () => {
  const { gateway } = makeGateway()
  const executor = executorOf(gateway)
  const run = executor.submit({ presetId: 'agent-test', input: {instruction: 'x' } }, 'desktop')
  await waitFor(() => executor.get(USER, run.agentRunId).status === 'succeeded', '运行完成')
  await assert.rejects(
    () => executor.confirm(USER, run.agentRunId, 'approve'),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
  await assert.rejects(
    () => executor.resume(USER, run.agentRunId),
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

/**
 * 1127 I-10：父子归因轴整面退场。原句（1106 DISPATCH-P C3 的正向钉）：「带父调起的快照写
 * `parentRunId`，顶层运行不出键」——提交入参的归因位、快照字段与调度器里的条件展开都已删除，
 * 本用例因此改负向：携带历史归因键的运行**被忽略**（不报错、不落库、出参与持久化记录都不出键），
 * 并在源码层钉住三枚退场字面在协议与 agent 包生产面的零残留。`persistRun` 三元组签名不随本批变化。
 */
test('1127 I-10：携带历史归因键的运行被忽略，出参与持久化记录都不出该键', async () => {
  const { gateway } = makeGateway()
  const snapshotKeys: Array<string[]> = []
  gateway.persistRun = async (record) => {
    snapshotKeys.push(Object.keys(record.snapshot))
  }
  const executor = executorOf(gateway)
  const stray = {
    presetId: 'agent-test',
    input: { instruction: '携带历史归因键' },
    parentRunId: 'run-legacy-parent',
    dispatchedByRunId: 'run-legacy-parent',
  }
  const snapshot = executor.submit(stray as never, 'desktop')
  assert.equal('parentRunId' in snapshot, false)
  assert.equal('dispatchedByRunId' in snapshot, false)
  await waitFor(() => executor.get(USER, snapshot.agentRunId).status === 'succeeded', '运行完成')
  const allKeys = snapshotKeys.flat()
  assert.equal(allKeys.length > 0, true, 'persistRun 至少收到一条记录（否则下面的不出键为恒真）')
  assert.equal(allKeys.includes('agentRunId'), true, '记录键集取的是运行快照本体')
  assert.equal(allKeys.includes('parentRunId'), false)
  assert.equal(allKeys.includes('dispatchedByRunId'), false)
  const final = executor.get(USER, snapshot.agentRunId)
  assert.equal('parentRunId' in final, false)
  assert.equal('dispatchedByRunId' in final, false)
  await executor.dispose()

  const presetSource = readFileSync(new URL('../src/preset.ts', import.meta.url), 'utf8')
  assert.ok(
    presetSource.includes("persistRun(record: Pick<AgentRunRecord, 'snapshot' | 'userId' | 'input'>): Promise<void>"),
  )
  // 退场字面锁：命中即列出文件名与词，读不到源码会被下一条正向锁挡住
  const retiredWords = ['parentRunId', 'dispatchedByRunId', 'listAgentRunsByParent']
  for (const relative of [
    '../src/run-scheduler.ts',
    '../src/executor.ts',
    '../src/loop.ts',
    '../src/free-create-chain.ts',
    '../../harness-protocol/src/index.ts',
  ]) {
    const source = readFileSync(new URL(relative, import.meta.url), 'utf8')
    assert.deepEqual(retiredWords.filter((word) => source.includes(word)), [], `${relative} 残留退场字面`)
  }
  const schedulerSource = readFileSync(new URL('../src/run-scheduler.ts', import.meta.url), 'utf8')
  assert.ok(schedulerSource.includes('params: { presetId: string; input: AgentRunInput }'))
})
