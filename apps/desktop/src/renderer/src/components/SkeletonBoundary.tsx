import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportFailure } from '@/runtime/services/error-surface'
import { RenderFailureCard } from './RenderFailureCard'
import { WindowBarFallback } from './WindowBarFallback'

/**
 * 1115 `D-01`：分区边界（header 段与 body 段各自一枚）。
 *
 * 与既有 `ui/ErrorBoundary.tsx` 的分工是刻意的：那一件只包插件贡献面（`ShellHost`／
 * `ContributionHost`），且失败时返回 `fallback ?? null`——不带任何外壳，用它包产品骨架
 * 等于把白屏换个触发条件。本件按 `scope` 给出**带外壳**的回退：body 段留错误卡、
 * header 段换同栏高裸壳，两段互不牵连（`R-01`／`R-03`）。
 *
 * 正常态直接返回 `children`，不插任何 DOM 包裹层——`.window-body` 内的弹性布局因此逐像素不变（`R-02`／K-5）。
 */
export type SkeletonScope = 'header' | 'body'

interface SkeletonBoundaryProps {
  scope: SkeletonScope
  children: ReactNode
}

interface SkeletonBoundaryState {
  error: Error | null
}

export class SkeletonBoundary extends Component<SkeletonBoundaryProps, SkeletonBoundaryState> {
  state: SkeletonBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): SkeletonBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // 骨架段名进日志，便于把「哪一层兜住了」与真机崩溃事件对齐复算（`R-11`／K-9）
    console.error(`[1115] render-failure scope=${this.props.scope}`, error, info.componentStack)
    reportFailure({ category: 'render', error, dedupKey: `render:${this.props.scope}` })
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    const { scope } = this.props
    return scope === 'header' ? <WindowBarFallback /> : <RenderFailureCard origin="body" error={error} dedupKey={`render:${scope}`} />
  }
}

/**
 * 1115 `R-09`：根边界——provider 或 `AppLayout` 自身抛错时的自包含外壳。
 *
 * 外壳自己重建 `.app-window`／`.window-bar`／`.window-body` 三段（类名与顺序同正常态），
 * 因为「header 在场」这件事不能依赖被兜对象还活着。它只吃 `window.soforgeDesktop`
 * 与内置词条，不吃 `LocaleProvider`／`ThemeProvider`／`@/ui`。
 */
export class RootErrorBoundary extends Component<{ children: ReactNode }, SkeletonBoundaryState> {
  state: SkeletonBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): SkeletonBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[1115] render-failure scope=root', error, info.componentStack)
    reportFailure({ category: 'render', error, dedupKey: 'render:root' })
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="app-window sf-site" data-testid="root-failure-shell">
        <WindowBarFallback />
        <div className="window-body">
          <RenderFailureCard origin="root" error={error} dedupKey="render:root" />
        </div>
      </div>
    )
  }
}
