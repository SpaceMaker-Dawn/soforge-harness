export { AgentRegistry } from './registry.ts'
export type { ModelSlot } from '@soforge/harness-protocol'
export { AgentExecutor, isActive, renderTemplate, resolvePath, type GateDecision } from './executor.ts'
export {
  parseFreeCreateSuggestion,
  runFreeCreateChain,
  type FreeCreateChainOptions,
  type FreeCreateSuggestion,
} from './free-create-chain.ts'
export {
  MAX_LOOP_TURNS,
  capabilitySurfaceOf,
  parseAgentReply,
  runAgentLoop,
  suggestedCallsOf,
  type AgentCallRequest,
  type AgentLoopOptions,
  type AgentLoopResult,
  type ParsedAgentReply,
} from './loop.ts'
export {
  ENTER_PLAN_TOOL,
  EXIT_PLAN_TOOL,
  PLAN_ENTER_TOOL_ID,
  PLAN_EXIT_TOOL_ID,
  PLAN_TOOLS,
  PLAN_TOOL_IDS,
  isPlanToolId,
  parsePlanMarkdown,
  type ExitPlanModeInput,
  type ParsedPlanMarkdown,
  type PlanToolId,
} from './tools/plan-tools.ts'
export {
  AGENT_DISPATCH_TOOL_ID,
  DISPATCH_AGENT_TOOL,
  DISPATCH_TOOL_IDS,
  DISPATCH_TOOLS,
  dispatchRunInputOf,
  isDispatchToolId,
  type DispatchAgentInput,
  type DispatchToolId,
} from './tools/dispatch-tools.ts'
export {
  createVisualPreset,
  type FieldSpec,
  type VisualPresetSpec,
} from './preset-kit.ts'
export {
  COMMERCE_HERO_RATIOS,
  COMMERCE_SCENE_RATIOS,
  createCommercePreset,
  type CommerceCategory,
  type CommercePlatform,
  type CommercePresetSpec,
} from './commerce-preset-kit.ts'
export {
  MENU_COMBO_RATIOS,
  MENU_HERO_RATIOS,
  MENU_TEXTURE_RATIOS,
  createMenuPreset,
  type DishForm,
  type FlavorZone,
  type MenuChannel,
  type MenuPresetSpec,
} from './menu-preset-kit.ts'
export {
  FURNITURE_DETAIL_RATIOS,
  FURNITURE_HERO_RATIOS,
  FURNITURE_SCENE_RATIOS,
  FURNITURE_SET_RATIOS,
  createFurniturePreset,
  type FurnitureChannel,
  type FurnitureForm,
  type FurniturePresetSpec,
  type MaterialProfile,
  type RoomProfile,
  type StyleProfile,
} from './furniture-preset-kit.ts'
export {
  createOrchestrationPreset,
  type OrchestrationPresetSpec,
  type OrchestrationStepSpec,
} from './orchestration-preset-kit.ts'
export {
  createArtistPreset,
  type ArtistPresetSpec,
} from './artist-preset-kit.ts'
export { CALLABLE_PRESET_BANS, VISUAL_FAMILY_PRESET_IDS } from './identity.ts'
export {
  AgentError,
  callablePresetProblem,
  composePreset,
  planSummaries,
  skillBindingsOf,
  skillScopeOf,
  skillToolId,
  suggestedCallsFromSteps,
  toolWhitelistOf,
  type AgentGateway,
  type AgentHistoryTurn,
  type AgentGateStep,
  type AgentLlmStep,
  type AgentPersistStep,
  type AgentPlanStep,
  type AgentPolicy,
  type AgentPreset,
  type AgentRunRecord,
  type AgentSkillStep,
  type AgentSuggestedCall,
  type AgentStepContext,
  type AgentStepImage,
  type AgentTextCompletion,
  type AgentTextDeltaHandler,
  type AgentToolCallToken,
} from './preset.ts'
