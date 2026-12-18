import { ARTIST_REFINE_FIELDS as IDENTITY_ARTIST_REFINE_FIELDS } from '../identity.ts'

/**
 * 1126：原画智能体（`agent-artist` 插件）并链改走 `runAgentLoop`——
 * 预设记录 `sessionShape: 'plan'`、`longTask: {}`，步骤表保持五键 `analyze/confirm/generate/revise/archive`，
 * 只作派生源与历史任务说明；`analyze` 不再要求严格 JSON 建议卡（去掉 `expect: 'json'` 与模板占位字段），
 * 按 loop 调用协议直接给出出图方案并调用 `image.t2i`／`image.edit`（比例 3:4、单张）。
 * free-create 链与固定五步驱动保留休眠、不再由在册预设命中。
 * 派生面 `skillScope` = `['t2i','edit']`、`toolWhitelist` = `['image.t2i','image.edit']`，与五枚视觉预设同形。
 */

export { artistPreset } from '../identity.ts'

/** 改写说明字段（文档与测试的符号锚；实例由 `identity.ts` 的 `ARTIST_REFINE_FIELDS` 提供）。 */
export const REFINE_FIELDS = IDENTITY_ARTIST_REFINE_FIELDS
