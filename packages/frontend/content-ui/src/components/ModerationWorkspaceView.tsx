/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CommunityPostReview } from './CommunityPostReview'
import { CommunityReportsPage } from './CommunityReportsPage'
import { CommunitySettingsPanel } from './CommunitySettingsPanel'

export type ModerationView =
  { readonly kind: 'review'; readonly postId: string } | { readonly kind: 'settings' } | { readonly kind: 'reports' }

export type ModerationWorkspaceViewProps = {
  readonly view: ModerationView
  readonly onChanged: () => void
  /** Abre a revisão de um post (a partir de uma denúncia). */
  readonly onReview: (postId: string) => void
  readonly onBack: () => void
}

/** As telas de moderação do workspace: revisão, configurações e denúncias. */
export function ModerationWorkspaceView({ view, onChanged, onReview, onBack }: ModerationWorkspaceViewProps) {
  if (view.kind === 'settings') return <CommunitySettingsPanel onClose={onBack} />
  if (view.kind === 'reports') return <CommunityReportsPage onOpenPost={onReview} onClose={onBack} />
  return <CommunityPostReview key={view.postId} postId={view.postId} onChanged={onChanged} onClose={onBack} />
}
