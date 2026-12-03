/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Resumo de uma ação em massa: quantos deram certo e, item a item, o que falhou e por quê.
 */

import { X } from 'lucide-react'

import type { BulkSummary } from '../lib/bulk'
import { usePaymentsText } from '../providers/PaymentsProvider'

export type BulkResultPanelProps = {
  readonly summary: BulkSummary
  readonly onDismiss: () => void
}

export function BulkResultPanel({ summary, onDismiss }: BulkResultPanelProps) {
  const { messages, format } = usePaymentsText()
  const total = summary.items.length
  const failedItems = summary.items.filter((item) => !item.isOk)
  const headline =
    summary.failedCount === 0
      ? format('bulkResultAllDone', { total })
      : format('bulkResultSummary', { done: summary.succeededCount, total })

  return (
    <section
      className={`apy-bulk-result${summary.failedCount > 0 ? ' apy-bulk-result--failed' : ''}`}
      role="status"
      aria-label={messages.bulkResultTitle}
    >
      <div className="apy-bulk-result-head">
        <strong>{headline}</strong>
        <button type="button" className="apy-icon-button" aria-label={messages.close} onClick={onDismiss}>
          <X aria-hidden="true" className="apy-icon" />
        </button>
      </div>
      {failedItems.length > 0 ? (
        <>
          <p className="apy-hint">{messages.bulkResultFailedTitle}</p>
          <ul className="apy-bulk-result-list">
            {failedItems.map((item) => (
              <li key={item.id}>{format('bulkResultItemFailed', { label: item.label, reason: item.message ?? '' })}</li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  )
}
