import { useEffect, useRef, useState } from 'react'
import { useI18n } from '@/i18n'
import { comfyViewUrl } from '@/workspace/data/comfyClient'
import { useAgentStream } from '@/services/agent-stream'
import { MarkdownLite } from '@/components/workspace/MarkdownLite'
import { agentAnswerOf, agentThinkingOf } from '@/workspace/agentCard'
import type { WorkspaceAgentImageRefDoc, WorkspaceAgentMessage } from '@/workspace/types'
import type { SessionLongTaskProjection } from '@desktop/shared/workspace'
import { SessionLongTaskCard } from './SessionLongTaskCard'

export interface WorkspaceAgentCardProps {
  message: WorkspaceAgentMessage
  /** 该运行是否为当前在途运行：仅当前运行可取消，历史卡片只读 */
  live: boolean
  onCancel: (agentRunId: string) => void
  onZoomImage: (src: string) => void
  onCopyInput: (text: string) => void
  /** Agent Long Task：当前会话的交付单元进度投影（仅运行中显示紧凑进度条） */
  longTask?: SessionLongTaskProjection | null
}

function imageUrl(ref: WorkspaceAgentImageRefDoc): string {
  return comfyViewUrl({ filename: ref.filename, subfolder: ref.subfolder, type: ref.type })
}

/** 思考区距底多少像素内仍算「在读最新」 */
const THINKING_STICK_GAP = 12

/**
 * 1088：会话流内的智能体运行卡片（替代原运行弹窗的进度、产物图与结构化结果）。
 *
 * 1114 I-08：卡片新增正文气泡与折叠思考区。气泡经 I-12 的共享渲染件排版，
 * 思考区按字面呈现；两者的内容源都是**结算步 `output`**，增量推送只在在途时兜底。
 */
export function WorkspaceAgentCard({
  message,
  live,
  onCancel,
  onZoomImage,
  onCopyInput,
  longTask,
}: WorkspaceAgentCardProps) {
  const { t } = useI18n()
  const [missing, setMissing] = useState<Set<string>>(() => new Set())
  // 1114 AC-09：思考区随正文是否开始而自动开合（见下方 effect）；用户手动开关过就不再自动改
  const [thinkingOpen, setThinkingOpen] = useState(false)
  const [thinkingManual, setThinkingManual] = useState(false)
  const thinkingBoxRef = useRef<HTMLPreElement | null>(null)
  const thinkingPinnedRef = useRef(true)

  // 1114 I-08／FE-02：在途读数只作兜底，结算记录到达即优先（见 agentAnswerOf 的顺序）
  const stream = useAgentStream(message.agentRunId)

  // 1101a I-04：awaiting-confirmation 由自由创作链确认门产生——等待用户放行或取消期间仍算运行中（可取消）
  const running =
    live &&
    (message.status === 'queued' ||
      message.status === 'running' ||
      message.status === 'awaiting-confirmation')
  const loop = loopProgressOf(message)
  const interruptedHint = message.status === 'interrupted'
  const liveView = running ? stream : null
  const answer = agentAnswerOf(message, liveView)
  const thinking = agentThinkingOf(message, liveView)

  // 正式输出开始前把思考过程摊开（模型在想什么是当下唯一可读的东西），正文一出现就收起让位给交付物
  const answerStarted = Boolean(answer)
  useEffect(() => {
    if (!thinkingManual) setThinkingOpen(Boolean(thinking) && !answerStarted)
  }, [thinkingManual, thinking, answerStarted])

  // 思考区自己是限高滚动盒：流式增长时跟着读，除非用户已经往上翻
  useEffect(() => {
    if (!thinkingOpen) {
      thinkingPinnedRef.current = true
      return
    }
    const box = thinkingBoxRef.current
    if (box && thinkingPinnedRef.current) box.scrollTop = box.scrollHeight
  }, [thinking, thinkingOpen])

  function markMissing(filename: string): void {
    setMissing((current) => (current.has(filename) ? current : new Set([...current, filename])))
  }

  return (
    <article className={`msg agent-card is-${message.status}`} data-agent-run-id={message.agentRunId}>
      <header className="agent-card-head">
        <svg className="icon" aria-hidden="true">
          <use href="#i-sparkles" />
        </svg>
        <b className="agent-card-name">{message.agentName}</b>
        <span className={`agent-card-status is-${message.status}`}>
          {t(`agents.status.${message.status}`)}
        </span>
        <span className="agent-card-time">{message.time}</span>
        <button
          type="button"
          className="agent-card-copy"
          onClick={() => onCopyInput(message.input)}
          title={t('agents.card.copyInput')}
          aria-label={t('agents.card.copyInput')}
        >
          <svg className="icon" aria-hidden="true">
            <use href="#i-copy" />
          </svg>
        </button>
      </header>

      {running && loop && (
        <p className="agent-card-progress" role="status">
          {t('agents.card.progress', { turn: loop.turn, calls: loop.calls })}
        </p>
      )}
      {running && longTask?.known ? (
        <SessionLongTaskCard longTask={longTask} watermark={longTask.derivedFromSeq} compact />
      ) : null}
      {interruptedHint && (
        <p className="agent-card-interrupted" role="status">{t('agents.card.interruptedHint')}</p>
      )}

      {/* 1114 I-08／FE-04：思考区在模型未给推理时整块不出现——不留空壳、不放占位文案 */}
      {thinking && (
        <div className="agent-card-thinking" data-testid="agent-thinking">
          <button
            type="button"
            className="agent-card-thinking-toggle"
            aria-expanded={thinkingOpen}
            aria-controls="agent-thinking-text"
            onClick={() => {
              setThinkingManual(true)
              setThinkingOpen((open) => !open)
            }}
          >
            <svg className="icon agent-card-thinking-chevron" aria-hidden="true">
              <use href="#i-chevron-right" />
            </svg>
            <span className="agent-card-thinking-label">{t('agents.card.thinkingTitle')}</span>
          </button>
          {/* 推理原文按字面呈现（FE-04），过 Markdown 会把模型写的星号变成排版 */}
          {thinkingOpen && (
            <pre
              className="agent-card-thinking-text"
              id="agent-thinking-text"
              data-testid="agent-thinking-text"
              ref={thinkingBoxRef}
              onScroll={(event) => {
                const box = event.currentTarget
                thinkingPinnedRef.current =
                  box.scrollHeight - box.scrollTop - box.clientHeight <= THINKING_STICK_GAP
              }}
            >
              {thinking}
            </pre>
          )}
        </div>
      )}

      {answer && (
        <div
          className={`agent-card-answer${answer.pending ? ' is-pending' : ''}`}
          data-testid="agent-answer"
          data-pending={answer.pending ? 'true' : undefined}
        >
          <MarkdownLite body={answer.text} className="agent-card-answer-md" testId="agent-answer-md" />
          {answer.incomplete && (
            <p className="agent-card-answer-incomplete" role="status" data-testid="agent-answer-incomplete">
              {t('agents.card.answerIncomplete')}
            </p>
          )}
        </div>
      )}

      {message.steps.length > 0 && (
        <ol className="agent-card-steps" aria-label={t('agents.card.stepsTitle')}>
          {message.steps.map((step) => (
            <li key={step.key} className={`agent-card-step is-${step.status}`}>
              <span className="agent-card-step-kind">{t(`agents.kind.${step.callIndex == null && step.turnIndex != null ? 'turn' : step.kind}`)}</span>
              <span className="agent-card-step-title">{step.title}</span>
              <span className="agent-card-step-state">{t(`agents.status.${step.status}`)}</span>
              {typeof step.durationMs === 'number' && step.durationMs > 0 && (
                <span className="agent-card-step-duration">{(step.durationMs / 1000).toFixed(1)}s</span>
              )}
              {step.error && <small className="agent-card-step-error">{step.error}</small>}
            </li>
          ))}
        </ol>
      )}

      {running && (
        <div className="agent-card-actions">
          <button type="button" className="agent-card-btn" onClick={() => onCancel(message.agentRunId)}>
            {t('agents.action.cancel')}
          </button>
        </div>
      )}

      {message.images.length > 0 && (
        <div className="agent-card-images">
          {message.images.map((ref) => {
            const src = imageUrl(ref)
            if (missing.has(ref.filename)) {
              return (
                <div className="agent-card-image-missing" key={`${ref.filename}-${ref.index}`} title={ref.filename}>
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-image" />
                  </svg>
                  <span>{t('agents.card.imageMissing', { filename: ref.filename })}</span>
                </div>
              )
            }
            return (
              <button
                type="button"
                className="agent-card-image"
                key={`${ref.filename}-${ref.index}`}
                onClick={() => onZoomImage(src)}
                title={ref.filename}
              >
                <img
                  src={src}
                  alt={t('agents.result.imageAlt')}
                  loading="lazy"
                  onError={() => markMissing(ref.filename)}
                />
              </button>
            )
          })}
        </div>
      )}

      {message.structured && (
        <dl className="agent-card-fields">
          <div className="agent-card-fields-title">{t('agents.result.structuredTitle')}</div>
          {Object.entries(message.structured).map(([key, value]) => {
            const fieldKey = `agents.fields.${key}`
            const label = t(fieldKey)
            return (
              <div className="agent-card-field" key={key}>
                <dt>{label === fieldKey ? key : label}</dt>
                <dd>{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
              </div>
            )
          })}
        </dl>
      )}

      {message.error && !running && <p className="agent-card-error" role="alert">{message.error}</p>}
    </article>
  )
}

/** 1093 I-04：当前轮次与本轮工具调用数（来自轮次/调用记录的只增字段）。 */
function loopProgressOf(message: WorkspaceAgentMessage): { turn: number; calls: number } | null {
  let turn = 0
  for (const step of message.steps) {
    if (typeof step.turnIndex === 'number' && step.turnIndex > turn) turn = step.turnIndex
  }
  if (!turn) return null
  const calls = message.steps.filter(
    (step) => step.turnIndex === turn && typeof step.callIndex === 'number',
  ).length
  return { turn, calls }
}
