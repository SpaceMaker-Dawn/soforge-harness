import type {
  WorkspaceGenerationMessage,
  WorkspaceImage,
  WorkspaceMessage,
} from '@/workspace/types'
import type { PendingPromptDraft } from '@/workspace/promptDraft'
import type { SessionLongTaskProjection } from '@desktop/shared/workspace'
import { WorkspaceAgentCard } from './WorkspaceAgentCard'
import { WorkspaceGenerationCard } from './WorkspaceGenerationCard'
import { WorkspacePromptDraftCard } from './WorkspacePromptDraftCard'
import { WorkspaceUserMessage } from './WorkspaceUserMessage'

export interface WorkspaceThreadProps {
  messages: WorkspaceMessage[]
  date: string
  operator: string
  avatarUrl: string
  canUploadArchive: boolean
  /** 1080：当前会话的待确认提示词草稿（仅内存） */
  draft?: PendingPromptDraft
  /** 1088：当前在途的智能体运行；只有它可取消/确认/续跑，历史卡片只读 */
  liveAgentRunId?: string | null
  /** Agent Long Task：当前会话的交付单元进度投影（运行中的卡片内显示紧凑进度条） */
  longTask?: SessionLongTaskProjection | null
  onCopy: (text: string) => void
  onZoom: (image: WorkspaceImage) => void
  onDownload: (image: WorkspaceImage) => void
  onArchive: (image: WorkspaceImage) => void
  onCopyPrompt: (message: WorkspaceGenerationMessage) => void
  onDownloadAll: (message: WorkspaceGenerationMessage) => void
  onArchiveAll: (message: WorkspaceGenerationMessage) => void
  onIterate: (message: WorkspaceGenerationMessage) => void
  onRegenerate: (message: WorkspaceGenerationMessage) => void
  onUpload: (message: WorkspaceGenerationMessage) => void
  onSettings: () => void
  /** 1088：智能体卡片的取消与看图（1093 I-06 起确认门/续跑入口随静态计划退场） */
  onAgentCancel: (agentRunId: string) => void
  onAgentZoom: (src: string) => void
  onDraftConfirm: (draft: PendingPromptDraft) => void
  onDraftCancel: (draft: PendingPromptDraft) => void
  onDraftRetry: (draft: PendingPromptDraft) => void
  onDraftQuote: (draft: PendingPromptDraft) => void
  onDraftCopy: (draft: PendingPromptDraft) => void
  onDraftCopyNegative: (draft: PendingPromptDraft) => void
}

export function WorkspaceThread({
  messages,
  date,
  operator,
  avatarUrl,
  canUploadArchive,
  draft,
  liveAgentRunId = null,
  longTask = null,
  onCopy,
  onZoom,
  onDownload,
  onArchive,
  onCopyPrompt,
  onDownloadAll,
  onArchiveAll,
  onIterate,
  onRegenerate,
  onUpload,
  onSettings,
  onAgentCancel,
  onAgentZoom,
  onDraftConfirm,
  onDraftCancel,
  onDraftRetry,
  onDraftQuote,
  onDraftCopy,
  onDraftCopyNegative,
}: WorkspaceThreadProps) {
  return (
    <div className="thread">
      <div className="thread-date">
        <span>{date}</span>
        <em>SESSION START</em>
      </div>

      {messages.map((message) => {
        if (message.kind === 'user') {
          return (
            <WorkspaceUserMessage
              key={message.id}
              message={message}
              operator={operator}
              avatarUrl={avatarUrl}
              onCopy={onCopy}
            />
          )
        }
        if (message.kind === 'agent') {
          return (
            <WorkspaceAgentCard
              key={message.id}
              message={message}
              live={message.agentRunId === liveAgentRunId}
              onCancel={onAgentCancel}
              onZoomImage={onAgentZoom}
              onCopyInput={onCopy}
              longTask={longTask}
            />
          )
        }
        return (
          <WorkspaceGenerationCard
            key={message.id}
            message={message}
            canUploadArchive={canUploadArchive}
            onZoom={onZoom}
            onDownload={onDownload}
            onArchive={onArchive}
            onCopyPrompt={() => onCopyPrompt(message)}
            onDownloadAll={() => onDownloadAll(message)}
            onArchiveAll={() => onArchiveAll(message)}
            onIterate={() => onIterate(message)}
            onRegenerate={() => onRegenerate(message)}
            onUpload={() => onUpload(message)}
            onSettings={onSettings}
          />
        )
      })}

      {draft ? (
        <WorkspacePromptDraftCard
          draft={draft}
          onConfirm={onDraftConfirm}
          onCancel={onDraftCancel}
          onRetry={onDraftRetry}
          onQuote={onDraftQuote}
          onCopy={onDraftCopy}
          onCopyNegative={onDraftCopyNegative}
        />
      ) : null}
    </div>
  )
}
