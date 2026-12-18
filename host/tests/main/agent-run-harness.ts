import { AgentExecutor, AgentRegistry, RunScheduler, type AgentGateway, type AgentPolicy } from '@soforge/harness-agent'

/**
 * 1127（1119 D-03）宿主测试夹具：按 `agent-runtime` 同形装配真实 runner + RunScheduler。
 *
 * 队列/占用槽/确认门/取消都在 RunScheduler（即 `ctx.runs`），不是旧 executor 的门面；
 * 直接构造 `createAgentHostPlugins` 的测试（catalog/policy/model-slot/preset-packages）另按
 * `ctx.provide` 记录两缝，不经本 helper。
 */
export function runHarnessOf(
  gateway: AgentGateway,
  registry: AgentRegistry,
  policy: AgentPolicy = { assertCanRun() {} },
): { runner: AgentExecutor; scheduler: RunScheduler } {
  const runner = new AgentExecutor({ gateway, registry })
  const scheduler = new RunScheduler({
    runner,
    currentUser: () => gateway.currentUser(),
    presetOf: (presetId) => registry.get(presetId),
    assertCanRun: (userId, preset) => policy.assertCanRun(userId, preset),
    persistRun: (record) => gateway.persistRun(record),
    audit: (entry) => gateway.audit(entry),
  })
  return { runner, scheduler }
}
