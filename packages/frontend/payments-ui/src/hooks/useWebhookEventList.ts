/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Estado da lista de avisos do provedor com problema. Sem filtro de situação, mostra os dois que
 * pedem atenção (falhou e sem cobrança).
 */

import { useCallback, useEffect, useState } from 'react'

import { DEFAULT_WEBHOOK_LIST_STATE, type WebhookListState } from '../lib/listState'
import { usePaymentsContext } from '../providers/PaymentsProvider'
import {
  WEBHOOK_ATTENTION_STATUSES,
  type Paginated,
  type WebhookEvent,
  type WebhookEventStatus,
} from '../types/payments.types'
import { useAsyncResource, type AsyncResource } from './useAsyncResource'

export type WebhookEventListController = {
  readonly events: AsyncResource<Paginated<WebhookEvent>>
  readonly state: WebhookListState
  readonly selectedIds: ReadonlySet<string>
  readonly hasFilters: boolean
  readonly setSearch: (search: string) => void
  readonly setStatuses: (statuses: WebhookEventStatus[]) => void
  readonly setPage: (page: number) => void
  readonly setPageSize: (pageSize: number) => void
  readonly clearFilters: () => void
  readonly toggleSelected: (id: string) => void
  readonly setSelectedIds: (ids: ReadonlySet<string>) => void
}

export function useWebhookEventList(params: { readonly reloadKey?: number } = {}): WebhookEventListController {
  const { adminApi } = usePaymentsContext()
  const [state, setState] = useState<WebhookListState>(DEFAULT_WEBHOOK_LIST_STATE)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())
  const key = JSON.stringify({ state, reload: params.reloadKey ?? 0 })

  const events = useAsyncResource(async () => {
    const list = adminApi?.listWebhookEvents
    if (!list) throw new Error('payments-ui: listWebhookEvents ausente na API')
    return list({
      page: state.page,
      pageSize: state.pageSize,
      statuses: state.statuses.length ? state.statuses : WEBHOOK_ATTENTION_STATUSES,
      ...(state.search ? { search: state.search } : {}),
    })
  }, key)

  useEffect(() => setSelectedIds(new Set()), [key])

  const change = useCallback(
    (patch: Partial<WebhookListState>) => setState((current) => ({ ...current, page: 1, ...patch })),
    [],
  )

  return {
    events,
    state,
    selectedIds,
    hasFilters: Boolean(state.search || state.statuses.length),
    setSearch: useCallback((search: string) => change({ search }), [change]),
    setStatuses: (statuses) => change({ statuses }),
    setPage: (page) => setState((current) => ({ ...current, page })),
    setPageSize: (pageSize) => change({ pageSize }),
    clearFilters: () => change({ search: '', statuses: [] }),
    toggleSelected: (id) =>
      setSelectedIds((current) => {
        const next = new Set(current)
        if (!next.delete(id)) next.add(id)
        return next
      }),
    setSelectedIds,
  }
}
