/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ChargeKind, ChargeSortKey, ChargeStatus, SortOrder, WebhookEventStatus } from '../types/payments.types'

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const

export type ChargeListState = {
  readonly search: string
  readonly statuses: readonly ChargeStatus[]
  readonly kinds: readonly ChargeKind[]
  readonly sort: ChargeSortKey
  readonly order: SortOrder
  readonly page: number
  readonly pageSize: number
}

export const DEFAULT_CHARGE_LIST_STATE: ChargeListState = {
  search: '',
  statuses: [],
  kinds: [],
  sort: 'createdAt',
  order: 'desc',
  page: 1,
  pageSize: 20,
}

export type WebhookListState = {
  readonly search: string
  readonly statuses: readonly WebhookEventStatus[]
  readonly page: number
  readonly pageSize: number
}

export const DEFAULT_WEBHOOK_LIST_STATE: WebhookListState = {
  search: '',
  statuses: [],
  page: 1,
  pageSize: 20,
}
