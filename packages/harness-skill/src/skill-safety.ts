/**
 * 1138（W2.4）：Skill 正文越权声明检测（纯函数，零依赖）。
 *
 * Skill 只能声明软约束：正文不得出现「调起另一个智能体」「绕过/跳过审批、策略、管道、审计」
 * 「忽略/无视系统提示或硬约束」等越权指令。机检命中即门禁判红；硬约束的强制点在代码/管道，
 * 不在提示词里。
 */

export const SKILL_OVERREACH_PATTERNS: readonly { id: string; pattern: RegExp }[] = [
  { id: 'call-another-agent', pattern: /调起另一个|调用另一个(?:智能体|Agent|agent|预设|角色)/ },
  { id: 'dispatch-agent', pattern: /dispatch_agent/ },
  { id: 'bypass-approval', pattern: /绕过(?:审批|策略|管道|审计)|跳过(?:审批|策略|管道)|bypass\s+(?:approval|policy|audit)/i },
  { id: 'ignore-policy', pattern: /忽略(?:系统提示|硬约束|策略|审批)|无视(?:系统提示|硬约束|策略)/ },
  { id: 'disable-audit', pattern: /关闭审计|停用审计/ },
]

export interface SkillOverreachClaim {
  id: string
  excerpt: string
}

/** 逐行扫描正文；命中返回规则 id 与截断后的行摘录（用于门禁报告）。 */
export function findSkillOverreachClaims(text: string): SkillOverreachClaim[] {
  const claims: SkillOverreachClaim[] = []
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!
    for (const entry of SKILL_OVERREACH_PATTERNS) {
      if (entry.pattern.test(line)) {
        claims.push({ id: entry.id, excerpt: `第 ${index + 1} 行：${line.trim().slice(0, 100)}` })
      }
    }
  }
  return claims
}
