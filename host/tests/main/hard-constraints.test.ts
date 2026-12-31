import { readFileSync } from 'node:fs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { HarnessToolError, ToolExecutionPipeline } from '@soforge/harness-runtime'
import type { ToolPolicyPort } from '@soforge/harness-runtime'
import { createPolicyService } from '@host/main/harness-governance-plugins'
import { WorkspaceBoundaryError, assertWorkspaceContained } from '@host/main/workspace-containment'

/**
 * 1138（W2.4）：硬约束用例集（HC-04/06/10）——宿主侧工具管道、写盘边界与规则 deny 审计。
 */

const tool = {
  id: 'mail.send',
  name: '发送邮件',
  description: '测试用工具',
  inputSchema: { type: 'object', properties: {} },
  policy: 'allow' as const,
  riskTier: 'send' as const,
  available: true,
}

const dirs: string[] = []
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

describe('1138 硬约束（宿主侧）', () => {
  it('HC-04 工具调用必须经管道策略求值', async () => {
    let evaluateCalls = 0
    const policy: ToolPolicyPort = {
      evaluate: () => {
        evaluateCalls += 1
        return { decision: 'allow', policyRef: 'test.allow' }
      },
    }
    const pipeline = new ToolExecutionPipeline({ policy })
    const events: Array<{ kind: string; payload: Record<string, unknown> }> = []
    const execution = await pipeline.begin({
      tool,
      input: {},
      client: 'desktop',
      events: (event) => events.push(event as { kind: string; payload: Record<string, unknown> }),
      prepare: () => 'prepared',
    })
    expect(evaluateCalls).toBe(1)
    expect(events.some((event) => event.kind === 'tool/call' && event.payload.policyRef === 'test.allow')).toBe(true)
    await expect(execution.execute(async () => 'ok')).resolves.toBeDefined()
    expect(evaluateCalls).toBe(1)
  })

  it('HC-06 工作区写盘越界被拒绝', () => {
    const root = mkdtempSync(join(tmpdir(), 'sf-hard-ws-'))
    dirs.push(root)
    const inside = join(root, 'nested', 'a.txt')
    expect(assertWorkspaceContained(root, inside, 'escape-before-write', '越界')).toBe(inside)
    expect(() => assertWorkspaceContained(root, join(root, '..', 'escape.txt'), 'escape-before-write', '越界'))
      .toThrow(WorkspaceBoundaryError)
    expect(() => assertWorkspaceContained(root, join(root, '..', 'escape.txt'), 'escape-before-write', '越界'))
      .toThrow(/越界/)
  })

  it('HC-10 规则 deny 产出 CONSTRAINT_VIOLATION 并入审计', async () => {
    const violations: Array<{ ruleId: string; policyRef: string; effect: string; toolId: string; client: string }> = []
    const policy = createPolicyService({
      rules: [
        {
          id: 'no-send-mail',
          version: '1.0.0',
          owner: 'governance',
          severity: 'hard',
          effect: 'deny',
          match: { toolId: 'mail.send' },
          message: '禁止发送外部邮件',
          citation: 'SEC-03',
        },
      ],
      onRuleViolation: (info) => violations.push(info),
    })
    const evaluated = policy.evaluate({ toolId: 'mail.send', client: 'desktop' })
    expect(evaluated.decision).toBe('deny')
    expect(evaluated.policyRef).toBe('rule.no-send-mail')
    expect(violations).toEqual([
      expect.objectContaining({ ruleId: 'no-send-mail', policyRef: 'rule.no-send-mail', effect: 'deny', toolId: 'mail.send', client: 'desktop' }),
    ])

    const pipeline = new ToolExecutionPipeline({ policy })
    const events: Array<{ kind: string; payload: Record<string, unknown> }> = []
    let error: unknown
    try {
      await pipeline.begin({
        tool,
        input: {},
        client: 'desktop',
        events: (event) => events.push(event as { kind: string; payload: Record<string, unknown> }),
        prepare: () => {
          throw new Error('规则 deny 时不应触达 prepare')
        },
      })
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(HarnessToolError)
    expect((error as HarnessToolError).code).toBe('CONSTRAINT_VIOLATION')
    expect((error as HarnessToolError).policyRef).toBe('rule.no-send-mail')
    expect((error as HarnessToolError).message).toContain('rule.no-send-mail')
    expect(events.some((event) => event.kind === 'tool/approval'
      && event.payload.decision === 'deny'
      && event.payload.policyRef === 'rule.no-send-mail')).toBe(true)

    // 装配链现文锁：宿主把规则命中回调接到审计行（带 policyRef）
    const source = readFileSync(new URL('../../../host/src/main/harness-plugins.ts', import.meta.url), 'utf8')
    expect(source).toContain('policyRef: info.policyRef')
    expect(source).toContain('decision: info.effect')
    expect(source).toContain("kind: 'policy'")
  })

  it('规则配置装配链：index.ts 透传 policy 段，harness-plugins 把 rules 交给治理插件', () => {
    const indexSource = readFileSync(new URL('../../../host/src/main/index.ts', import.meta.url), 'utf8')
    expect(indexSource).toContain('policy: appConfig.policy')
    const pluginsSource = readFileSync(new URL('../../../host/src/main/harness-plugins.ts', import.meta.url), 'utf8')
    expect(pluginsSource).toContain('rules: deps.policy.rules')
    expect(pluginsSource).toContain('onRuleViolation')
  })
})
