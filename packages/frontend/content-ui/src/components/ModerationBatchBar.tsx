/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { BulkModerationAction } from '@adatechnology/content-contracts'
import { X } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { useBulkModeration } from '../hooks/useBulkModeration'
import type { PostListTab } from '../hooks/usePostList'
import { useContentText } from '../providers/ContentProvider'
import { BulkActionButtons } from './BulkActionButtons'
import { BulkDialogs } from './BulkDialogs'

export type ModerationBatchBarProps = {
  readonly ids: readonly string[]
  readonly tab: PostListTab | undefined
  readonly expectedUpdatedAt?: Readonly<Record<string, string>>
  readonly titlesById?: Readonly<Record<string, string>>
  readonly onClearSelection: () => void
  readonly onDone: () => void
}

/** Ações em lote da moderação: um pedido, resultado por post. */
export function ModerationBatchBar({
  ids,
  tab,
  expectedUpdatedAt,
  titlesById,
  onClearSelection,
  onDone,
}: ModerationBatchBarProps): ReactNode {
  const { messages, format } = useContentText()
  const [pending, setPending] = useState<BulkModerationAction | undefined>()
  const bulk = useBulkModeration({
    ids,
    ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
    ...(titlesById ? { titlesById } : {}),
    onDone: () => {
      setPending(undefined)
      onDone()
    },
  })

  function handleClick(action: BulkModerationAction): void {
    if (action === 'approve' || action === 'unpublish') return void bulk.run(action)
    setPending(action)
  }

  return (
    <div className="adc-batch-bar" role="region" aria-label={messages.batchLabel}>
      <strong>{format('selectedCount', { count: ids.length })}</strong>
      <BulkActionButtons tab={tab} isBusy={bulk.isBusy} onAction={handleClick} />
      <button type="button" className="adc-button adc-button--compact adc-button--ghost" onClick={onClearSelection}>
        <X aria-hidden="true" className="adc-icon" />
        {messages.clearSelection}
      </button>
      {bulk.summary && (
        <span className="adc-batch-summary" role="status">
          {bulk.summary}
        </span>
      )}
      <BulkDialogs pending={pending} count={ids.length} bulk={bulk} onClose={() => setPending(undefined)} />
    </div>
  )
}
