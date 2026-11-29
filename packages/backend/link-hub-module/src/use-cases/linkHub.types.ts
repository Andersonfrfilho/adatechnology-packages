/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CreateLinkData, HubLink, UpdateLinkData } from '@adatechnology/link-hub-contracts'

export type CompanyReference = { readonly companyId: string }
export type LinkReference = CompanyReference & { readonly id: string }

/** Link as stored, without the 30-day window (the store computes it apart). */
export type StoredLink = Omit<HubLink, 'clicks'> & {
  readonly clickCount: number
  readonly lastClickedAt?: string
}

export interface LinkStorePort {
  /** Ordered by `sortOrder`, then creation. */
  list(params: CompanyReference): Promise<StoredLink[]>
  count(params: CompanyReference): Promise<number>
  create(params: CompanyReference & { readonly data: CreateLinkData; readonly sortOrder: number }): Promise<StoredLink>
  /** `undefined` when the link is not the company's. */
  update(params: LinkReference & { readonly data: UpdateLinkData; readonly now: Date }): Promise<StoredLink | undefined>
  remove(params: LinkReference): Promise<boolean>
  /** Writes `sortOrder = index` for each id, in one transaction. */
  reorder(params: CompanyReference & { readonly ids: readonly string[] }): Promise<void>
  /** Counts only an enabled link of the company; `false` otherwise. `day` is `YYYY-MM-DD` (UTC). */
  recordClick(params: LinkReference & { readonly now: Date; readonly day: string }): Promise<boolean>
  /** Clicks per link id since `sinceDay` (inclusive). */
  countClicksSince(params: CompanyReference & { readonly sinceDay: string }): Promise<ReadonlyMap<string, number>>
}

export interface ClockPort {
  now(): Date
}

export type LinkHubModuleConfig = {
  /** Default `['link-hub:admin']`. */
  readonly adminScopes?: readonly string[]
  readonly publicCacheControl?: string
  /** Default 50. */
  readonly maxLinks?: number
}

export type LinkHubDependencies = {
  readonly links: LinkStorePort
  readonly clock: ClockPort
  readonly config: LinkHubModuleConfig
}
