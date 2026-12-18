import { AgentExecutor } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import { RunScheduler } from '../src/run-scheduler.ts'
import type { AgentGateway, AgentPolicy } from '../src/preset.ts'

/**
 * 1127（1119 D-03）测试夹具：按宿主 `agent-runtime` 同形装配真实 runner + RunScheduler。
 *
 * 测试走的是**真调度器**（队列/占用槽/确认门/取消都在 RunScheduler），不是旧的 executor 门面；
 * 调度器不持网关，此处按宿主 `RunSchedulerDeps` 的六项注入。
 */
export function schedulerOf(
  gateway: AgentGateway,
  registry: AgentRegistry,
  policy: AgentPolicy = { assertCanRun() {} },
): RunScheduler {
  const runner = new AgentExecutor({ gateway, registry })
  return new RunScheduler({
    runner,
    currentUser: () => gateway.currentUser(),
    presetOf: (presetId) => registry.get(presetId),
    assertCanRun: (userId, preset) => policy.assertCanRun(userId, preset),
    persistRun: (record) => gateway.persistRun(record),
    audit: (entry) => gateway.audit(entry),
  })
}
