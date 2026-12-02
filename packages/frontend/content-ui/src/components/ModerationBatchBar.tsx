/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { BulkModerationAction } from '@adatechnology/content-contracts'
import { Archive, CircleCheck, CircleX, EyeOff, X, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { summarizeBulkResult } from '../lib/bulkSummary'
import { POST_LIST_TAB, type PostListTab } from '../hooks/usePostList'
import type { ContentMessages } from '../locales'
import { useContentAdminApi, useContentText } from '../providers/ContentProvider'
import { ActionDialog } from './ActionDialog'
import { ModerationNoteDialog } from './ModerationNoteDialog'

export type ModerationBatchBarProps = {
  readonly ids: readonly string[]
  readonly tab: PostListTab | undefined
  readonly onClearSelection: () => void
  readonly onDone: () => void
}

type ActionView = {
  readonly action: BulkModerationAction
  readonly icon: LucideIcon
  readonly label: keyof ContentMessages
}

const ACTIONS: readonly ActionView[] = [
  { action: 'approve', icon: CircleCheck, label: 'bulkApprove' },
  { action: 'reject', icon: CircleX, label: 'bulkReject' },
  { action: 'unpublish', icon: EyeOff, label: 'bulkUnpublish' },
  { action: 'archive', icon: Archive, label: 'bulkArchiveCommunity' },
]

/** Aprovar/recusar só na fila; despublicar só no que está no ar; arquivar em qualquer aba. */
function isActionAvailable(action: BulkModerationAction, tab: PostListTab | undefined): boolean {
  if (action === 'approve' || action === 'reject') return tab === POST_LIST_TAB.PENDING_REVIEW
  if (action === 'unpublish') return tab === POST_LIST_TAB.PUBLISHED
  return true
}

/** Ações em lote da moderação: um pedido, resultado por post ("3 aprovados, 1 falhou: motivo"). */
export function ModerationBatchBar({ ids, tab, onClearSelection, onDone }: ModerationBatchBarProps): ReactNode {
  const api = useContentAdminApi()
  const text = useContentText()
  const { messages, format } = text
  const [pending, setPending] = useState<BulkModerationAction | undefined>()
  const [isBusy, setIsBusy] = useState(false)
  const [summary, setSummary] = useState<string | undefined>()

  async function run(action: BulkModerationAction, note?: string): Promise<void> {
    if (!api.moderatePosts) return
    setIsBusy(true)
    try {
      const result = await api.moderatePosts({ action, ids, ...(note ? { note } : {}) })
      setSummary(summarizeBulkResult(result, action, text))
    } catch {
      setSummary(messages.reviewActionError)
    }
    setIsBusy(false)
    setPending(undefined)
    onDone()
  }

  function handleClick(action: BulkModerationAction): void {
    if (action === 'approve' || action === 'unpublish') return void run(action)
    setPending(action)
  }

  return (
    <div className="adc-batch-bar" role="region" aria-label={messages.batchLabel}>
      <strong>{format('selectedCount', { count: ids.length })}</strong>
      {ACTIONS.filter(({ action }) => isActionAvailable(action, tab)).map(({ action, icon: Icon, label }) => (
        <button
          key={action}
          type="button"
          className={`adc-button adc-button--compact${action === 'archive' ? ' adc-button--danger' : ''}`}
          disabled={isBusy}
          onClick={() => handleClick(action)}
        >
          <Icon aria-hidden="true" className="adc-icon" />
          {messages[label]}
        </button>
      ))}
      <button type="button" className="adc-button adc-button--compact adc-button--ghost" onClick={onClearSelection}>
        <X aria-hidden="true" className="adc-icon" />
        {messages.clearSelection}
      </button>
      {summary && (
        <span className="adc-batch-summary" role="status">
          {summary}
        </span>
      )}
      {pending === 'reject' && (
        <ModerationNoteDialog
          title={messages.noteDialogRejectTitle}
          confirmLabel={messages.reviewReject}
          isRequired
          isBusy={isBusy}
          onConfirm={(note) => void run('reject', note)}
          onClose={() => setPending(undefined)}
        />
      )}
      {pending === 'archive' && (
        <ActionDialog
          title={messages.bulkArchiveCommunity}
          confirmLabel={messages.bulkArchiveCommunity}
          isBusy={isBusy}
          onClose={() => setPending(undefined)}
          onConfirm={() => void run('archive')}
        >
          <p>{format('bulkArchiveCommunityConfirm', { count: ids.length })}</p>
        </ActionDialog>
      )}
    </div>
  )
}
