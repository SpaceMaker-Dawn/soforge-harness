/**
 * 2026-12-13（用户口径「统一走 LLM；显式关闭时也要给模拟回答」）：确认卡内容的**确定性规则整理**兑底。
 *
 * 落点与红线：
 * - **纯函数、零运行时依赖、确定性**——不读时间、不用随机、不发网络、不 import i18n，同输入必同输出。
 * - **不得 import `host/`**（跨层）：宿主那份 `mergeNegativeTerms` 在主进程侧（`host/src/main/prompt-organize.ts`），
 *   渲染层要合并去重就在本文件自己实现一份小工具。
 * - **规不得假装理解**：只做「原文清洗 + 按用户显式选定的工作流形态追加通用词」。
 *   不做任何关键词猜测（不因「性感身材」就追加「人体结构」之类的角色专属词），也不生成意图分析七字段——
 *   卡片按空值隐藏，留空比造假诚实。总结句由调用方按词条组句（本模块不碰 i18n），因此这里不返回 summary。
 * - 不计 AI 用量：不调模型，沿用 `seedDraftFromSource` 的既有口径。
 */

/** 正向通用画质 / 结构词：与用户内容无关，任何形态都成立 */
const GENERIC_QUALITY_TERMS = ['高质量', '细节丰富', '构图完整', '光影自然'] as const

/**
 * 按技能追加的结构词。取值只来自 `request.mode`——那是用户在「+」菜单里显式选定的工作流形态，
 * 不是对内容的猜测。口径对齐宿主 `prompt-organize.ts` 的 `MODE_HINTS`（同一形态说同一件事），
 * 未列出的形态（含自定义工作流）只吃上面的通用词，不编造专属要求。
 * 2026-12-14 必修 3：`edit` **不得追加保留断言**（旧值里有「保持原图人物与构图」）。宿主对同一形态的
 * 口径是让模型自己分辨保留项与改动项（`host/src/main/prompt-organize.ts` 的 `MODE_HINTS.edit`），
 * 规则面没有这个判断力：用户写「把人物换成一只猫」时，「保持原图人物」与用户要求**直接对立**——
 * 那正是「规则假装理解」。只留一句对任何改动都成立的措辞（改动区域要自然），保留项交给模型或用户。
 */
const MODE_QUALITY_TERMS: Readonly<Record<string, readonly string[]>> = {
  edit: ['改动区域自然过渡'],
  archive: ['角色一致性', '三视角结构可用'],
}

/** 反向通用缺陷词（不含任何题材判断），与宿主 t2i 系统提示的「只写需要规避的画面缺陷」同口径 */
const GENERIC_NEGATIVE_TERMS = ['低质量', '模糊', '畸变', '多余肢体', '构图裁切', '水印', '文字'] as const

/** 词条分隔符：中英逗号、顿号、分号都按分隔处理（带括号的采样权重整条保留，不在本面拆） */
const TERM_SPLIT = /[，,、;；]+/

/** 尾部要剥掉的标点尾巴：只清「句末语气」，不动正文里的引号与括号 */
const EDGE_PUNCT = /[\s。．.,，、!！?？~～;；:：]+$/

export interface RuleOrganizeInput {
  /** 用户原文（输入框正文） */
  prompt: string
  /** 输入框已有的反向提示词；保留并与通用缺陷词合并 */
  negative?: string
  /** 当前技能形态，仅用于挑选追加哪组结构词 */
  mode?: string
}

export interface RuleOrganizeResult {
  prompt: string
  negative: string
}

/** 折叠空白、剥掉标点尾巴；剥空则回落折叠后的原文——绝不让正向变成空串 */
function cleanSourceText(value: string): string {
  const collapsed = value.replace(/\s+/g, ' ').trim()
  const stripped = collapsed.replace(EDGE_PUNCT, '')
  return stripped || collapsed
}

/** 拆条 + 去重（大小写不敏感）+ 保序；空条目丢弃。**只作用于词条，不作用于正向原文** */
function mergeTerms(groups: readonly (readonly string[])[]): string[] {
  const seen = new Set<string>()
  const merged: string[] = []
  for (const group of groups) {
    for (const raw of group) {
      for (const piece of raw.split(TERM_SPLIT)) {
        const term = piece.trim()
        if (!term) continue
        const key = term.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        merged.push(term)
      }
    }
  }
  return merged
}

/**
 * 规则整理主入口。正向 = 原文清洗后**逐字保留**（不再拆条、不再按逗号去重，那是改写用户的话），
 * 再追加通用画质词与该形态的结构词；反向 = 输入框已有项在前、通用缺陷词在后（与宿主
 * `mergeNegativeTerms` 的入参序同形），拆条去重保序。不做长度截断：正文超长的守卫在提交面与宿主，
 * 在这里静默截断等于改掉用户的要求。
 */
export function ruleOrganizeDraft(request: RuleOrganizeInput): RuleOrganizeResult {
  const source = cleanSourceText(request.prompt)
  const qualityTerms = [...GENERIC_QUALITY_TERMS, ...(MODE_QUALITY_TERMS[request.mode ?? ''] ?? [])]
  return {
    prompt: [...(source ? [source] : []), ...mergeTerms([qualityTerms])].join('，'),
    negative: mergeTerms([[request.negative ?? ''], GENERIC_NEGATIVE_TERMS]).join('，'),
  }
}
