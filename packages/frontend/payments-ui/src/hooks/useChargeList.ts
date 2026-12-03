/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Estado da lista de cobranças (camada headless): busca, situação, forma, ordem, página e seleção.
 */

import { useCallback, useEffect, useState } from 'react'

import { DEFAULT_CHARGE_LIST_STATE, type ChargeListState } from '../lib/listState'
import { usePaymentsAdminApi } from '../providers/PaymentsProvider'
import type { ListChargesParams } from '../providers/types'
import type { Charge, ChargeKind, ChargeSortKey, ChargeStatus, Paginated } from '../types/payments.types'
import { useAsyncResource, type AsyncResource } from './useAsyncResource'

export type ChargeListController = {
  readonly charges: AsyncResource<Paginated<Charge>>
  readonly state: ChargeListState
  readonly filters: Omit<ListChargesParams, 'page' | 'pageSize'>
  readonly selectedIds: ReadonlySet<string>
  readonly hasFilters: boolean
  readonly setSearch: (search: string) => void
  readonly setStatuses: (statuses: ChargeStatus[]) => void
  readonly setKinds: (kinds: ChargeKind[]) => void
  readonly toggleSort: (sort: ChargeSortKey) => void
  readonly setPage: (page: number) => void
  readonly setPageSize: (pageSize: number) => void
  readonly clearFilters: () => void
  readonly toggleSelected: (id: string) => void
  readonly setSelectedIds: (ids: ReadonlySet<string>) => void
}

export type UseChargeListParams = {
  /** Fixa a lista numa referência do host. */
  readonly reference?: string
  readonly reloadKey?: number
}

export function useChargeList(params: UseChargeListParams = {}): ChargeListController {
  const api = usePaymentsAdminApi()
  const [state, setState] = useState<ChargeListState>(DEFAULT_CHARGE_LIST_STATE)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())

  const filters: Omit<ListChargesParams, 'page' | 'pageSize'> = {
    sort: state.sort,
    order: state.order,
    ...(state.search ? { search: state.search } : {}),
    ...(state.statuses.length ? { statuses: state.statuses } : {}),
    ...(state.kinds.length ? { kinds: state.kinds } : {}),
    ...(params.reference ? { reference: params.reference } : {}),
  }
  const key = JSON.stringify({ filters, page: state.page, pageSize: state.pageSize, reload: params.reloadKey ?? 0 })

  const charges = useAsyncResource(
    () => api.listCharges({ ...filters, page: state.page, pageSize: state.pageSize }),
    key,
  )

  // Lista mudou: a seleção antiga apontaria para linhas que sumiram.
  useEffect(() => setSelectedIds(new Set()), [key])

  // Filtro novo volta à primeira página.
  const change = useCallback(
    (patch: Partial<ChargeListState>) => setState((current) => ({ ...current, page: 1, ...patch })),
    [],
  )

  return {
    charges,
    state,
    filters,
    selectedIds,
    hasFilters: Boolean(
      state.search ||
      state.statuses.length ||
      state.kinds.length ||
      state.sort !== DEFAULT_CHARGE_LIST_STATE.sort ||
      state.order !== DEFAULT_CHARGE_LIST_STATE.order,
    ),
    setSearch: useCallback((search: string) => change({ search }), [change]),
    setStatuses: (statuses) => change({ statuses }),
    setKinds: (kinds) => change({ kinds }),
    // Mesma coluna alterna asc → desc → padrão (neutro).
    toggleSort: (sort) => {
      if (state.sort !== sort) return change({ sort, order: 'asc' })
      if (state.order === 'asc') return change({ order: 'desc' })
      return change({ sort: DEFAULT_CHARGE_LIST_STATE.sort, order: DEFAULT_CHARGE_LIST_STATE.order })
    },
    setPage: (page) => setState((current) => ({ ...current, page })),
    setPageSize: (pageSize) => change({ pageSize }),
    clearFilters: () =>
      change({
        search: '',
        statuses: [],
        kinds: [],
        sort: DEFAULT_CHARGE_LIST_STATE.sort,
        order: DEFAULT_CHARGE_LIST_STATE.order,
      }),
    toggleSelected: (id) =>
      setSelectedIds((current) => {
        const next = new Set(current)
        if (!next.delete(id)) next.add(id)
        return next
      }),
    setSelectedIds,
  }
}
