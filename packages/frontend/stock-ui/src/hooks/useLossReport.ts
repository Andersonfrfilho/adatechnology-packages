/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Estado da tela de perdas: filtros, ordenação e paginação no servidor. Data digitada inválida não dispara busca
 * (fica o último resultado válido e o erro no campo).
 */

import { useAsyncResource, type AsyncResource } from '@adatechnology/recipes-ui'
import type { LossCategory, LossReport, LossReportSort, ReportBucket, SortOrder } from '@adatechnology/stock-contracts'
import { useState } from 'react'

import { browserTimeZone, resolvePeriod, type PeriodPreset, type ReportPeriod } from '../lib/lossReport'
import { useStockApi } from '../providers/StockProvider'

export type LossReportFilters = {
  readonly preset: PeriodPreset
  readonly fromText: string
  readonly toText: string
  readonly category: LossCategory | ''
  readonly bucket: ReportBucket
}

export type LossReportState = {
  readonly filters: LossReportFilters
  readonly setFilter: <TKey extends keyof LossReportFilters>(key: TKey, value: LossReportFilters[TKey]) => void
  readonly period: ReportPeriod | undefined
  readonly sort: LossReportSort
  readonly order: SortOrder
  readonly toggleSort: (sort: LossReportSort) => void
  readonly page: number
  readonly pageSize: number
  readonly setPage: (page: number) => void
  readonly setPageSize: (pageSize: number) => void
  readonly report: AsyncResource<LossReport | undefined>
  /** Todas as linhas do filtro (exportação "todos"). */
  readonly loadAllRows: () => Promise<LossReport['rows']>
}

const EXPORT_PAGE_SIZE = 100

export function useLossReport(now: () => Date = () => new Date()): LossReportState {
  const api = useStockApi()
  const [filters, setFilters] = useState<LossReportFilters>({
    preset: '30',
    fromText: '',
    toText: '',
    category: '',
    bucket: 'day',
  })
  const [sort, setSort] = useState<LossReportSort>('value')
  const [order, setOrder] = useState<SortOrder>('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const period = resolvePeriod({ ...filters, now: now() })
  const timeZone = browserTimeZone()
  const baseQuery = {
    ...(period ?? {}),
    timeZone,
    bucket: filters.bucket,
    sort,
    order,
    ...(filters.category ? { category: filters.category } : {}),
  }
  const key = JSON.stringify({ ...baseQuery, page, pageSize, valid: Boolean(period) })
  const report = useAsyncResource(
    () =>
      period && api.getLossReport ? api.getLossReport({ ...baseQuery, page, pageSize }) : Promise.resolve(undefined),
    key,
  )

  function setFilter<TKey extends keyof LossReportFilters>(name: TKey, value: LossReportFilters[TKey]): void {
    setFilters((current) => ({ ...current, [name]: value }))
    setPage(1)
  }

  function toggleSort(next: LossReportSort): void {
    if (next === sort) setOrder((current) => (current === 'asc' ? 'desc' : 'asc'))
    else {
      setSort(next)
      setOrder(next === 'ingredient' || next === 'category' ? 'asc' : 'desc')
    }
    setPage(1)
  }

  async function loadAllRows(): Promise<LossReport['rows']> {
    if (!period || !api.getLossReport) return []
    const getReport = api.getLossReport
    const first = await getReport({ ...baseQuery, page: 1, pageSize: EXPORT_PAGE_SIZE })
    const pages = Array.from({ length: first.pagination.totalPages - 1 }, (_unused, index) => index + 2)
    const rest = await Promise.all(
      pages.map((number) => getReport({ ...baseQuery, page: number, pageSize: EXPORT_PAGE_SIZE })),
    )
    return [first, ...rest].flatMap((result) => result.rows)
  }

  return {
    filters,
    setFilter,
    period,
    sort,
    order,
    toggleSort,
    page,
    pageSize,
    setPage,
    setPageSize: (size) => {
      setPageSize(size)
      setPage(1)
    },
    report,
    loadAllRows,
  }
}
