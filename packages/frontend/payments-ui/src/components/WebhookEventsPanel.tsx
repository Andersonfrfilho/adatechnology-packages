/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Avisos do provedor que falharam ou não acharam cobrança: motivo, reprocesso por item e em massa
 * (com resumo do que falhou e por quê).
 */

import { RotateCw } from 'lucide-react'
import { useState } from 'react'

import { useBulkRun } from '../hooks/useBulkRun'
import { useWebhookEventList } from '../hooks/useWebhookEventList'
import { describeError } from '../lib/apiError'
import { WEBHOOK_STATUS_LABEL_KEY } from '../lib/labels'
import { webhookTypeLabel } from '../lib/webhookLabels'
import { usePaymentsContext, usePaymentsText } from '../providers/PaymentsProvider'
import { WEBHOOK_ATTENTION_STATUSES, type WebhookEvent } from '../types/payments.types'
import { BulkResultPanel } from './BulkResultPanel'
import { FilterChips } from './FilterChips'
import { ListToolbar } from './ListToolbar'
import { Pagination } from './Pagination'
import { WebhookEventRows } from './WebhookEventRows'

export type WebhookEventsPanelProps = {
  readonly reloadKey?: number
  readonly isTitleHidden?: boolean
}

export function WebhookEventsPanel({ reloadKey, isTitleHidden = false }: WebhookEventsPanelProps) {
  const { adminApi } = usePaymentsContext()
  const { messages, format } = usePaymentsText()
  const list = useWebhookEventList(reloadKey === undefined ? {} : { reloadKey })
  const bulk = useBulkRun()
  const [statusMessage, setStatusMessage] = useState<string>()
  const [errorMessage, setErrorMessage] = useState<string>()
  const reprocess = adminApi?.reprocessWebhookEvent
  const page = list.events.data
  const events = page?.data ?? []

  async function handleReprocessOne(event: WebhookEvent): Promise<void> {
    if (!reprocess) return
    setStatusMessage(undefined)
    setErrorMessage(undefined)
    try {
      await reprocess(event.id)
      setStatusMessage(messages.webhookReprocessDone)
      list.events.reload()
    } catch (error) {
      setErrorMessage(describeError(messages, error))
    }
  }

  async function handleReprocessBulk(): Promise<void> {
    if (!reprocess) return
    const byId = new Map(events.map((event) => [event.id, event]))
    await bulk.run({
      ids: [...list.selectedIds],
      labelOf: (id) => {
        const event = byId.get(id)
        return event ? webhookTypeLabel(event, messages) : id
      },
      action: (id) => reprocess(id),
    })
    list.events.reload()
  }

  return (
    <section className="apy-root apy-list" aria-labelledby="apy-webhooks-title">
      <h2 id="apy-webhooks-title" className={isTitleHidden ? 'apy-visually-hidden' : 'apy-title'}>
        {messages.webhooksTitle}
      </h2>
      <ListToolbar
        id="apy-webhooks"
        search={list.state.search}
        searchPlaceholder={messages.webhooksSearchPlaceholder}
        onSearchChange={list.setSearch}
        total={page?.pagination.total}
        hasFilters={list.hasFilters}
        onClearFilters={list.clearFilters}
        filters={
          <FilterChips
            label={messages.filterWebhookStatus}
            options={WEBHOOK_ATTENTION_STATUSES.map((value) => ({
              value,
              label: messages[WEBHOOK_STATUS_LABEL_KEY[value]],
            }))}
            selected={list.state.statuses}
            onChange={list.setStatuses}
          />
        }
      />
      {list.selectedIds.size > 0 && reprocess ? (
        <div
          className="apy-batch-bar"
          role="region"
          aria-label={format('selectedCount', { count: list.selectedIds.size })}
        >
          <span>{format('selectedCount', { count: list.selectedIds.size })}</span>
          <button
            type="button"
            className="apy-button apy-button--ghost"
            disabled={bulk.isRunning}
            onClick={() => void handleReprocessBulk()}
          >
            <RotateCw aria-hidden="true" className="apy-icon" />
            <span>{bulk.isRunning ? messages.bulkRunning : messages.webhookReprocessBulk}</span>
          </button>
        </div>
      ) : null}
      {bulk.summary ? <BulkResultPanel summary={bulk.summary} onDismiss={bulk.dismiss} /> : null}
      {statusMessage ? (
        <p role="status" className="apy-status apy-status--success">
          {statusMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p role="alert" className="apy-error">
          {errorMessage}
        </p>
      ) : null}
      {list.events.error ? (
        <div className="apy-empty" role="alert">
          <p>{messages.loadError}</p>
          <button type="button" className="apy-button apy-button--ghost" onClick={list.events.reload}>
            {messages.retry}
          </button>
        </div>
      ) : !page ? (
        <p className="apy-empty" aria-busy="true">
          {messages.loading}
        </p>
      ) : events.length === 0 ? (
        <p className="apy-empty">{list.hasFilters ? messages.empty : messages.webhooksEmpty}</p>
      ) : (
        <WebhookEventRows
          events={events}
          selectedIds={list.selectedIds}
          canReprocess={Boolean(reprocess)}
          onToggleSelected={list.toggleSelected}
          onSelectAll={list.setSelectedIds}
          onReprocess={(event) => void handleReprocessOne(event)}
        />
      )}
      {page ? (
        <Pagination
          id="apy-webhooks"
          page={page.pagination.page}
          totalPages={page.pagination.totalPages}
          pageSize={list.state.pageSize}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
        />
      ) : null}
    </section>
  )
}
