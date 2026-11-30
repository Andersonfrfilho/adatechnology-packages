/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  CLICK_STATS_WINDOW_DAYS,
  InvalidLinkOrderError,
  LINK_LIMITS,
  LinkLimitReachedError,
  LinkNotFoundError,
  createLinkSchema,
  reorderLinksSchema,
  updateLinkSchema,
  type CreateLinkInput,
  type HubLink,
  type ReorderLinksInput,
  type UpdateLinkInput,
} from '@adatechnology/link-hub-contracts'

import { windowStartDay } from '../shared/clickDay'
import type { CompanyReference, LinkHubDependencies, LinkReference, StoredLink } from './linkHub.types'

function withStats(link: StoredLink, last30Days: number): HubLink {
  const { clickCount, lastClickedAt, ...rest } = link
  return { ...rest, clicks: { total: clickCount, last30Days, ...(lastClickedAt ? { lastClickedAt } : {}) } }
}

export class ListLinksUseCase {
  constructor(private readonly dependencies: LinkHubDependencies) {}

  async execute(params: CompanyReference): Promise<HubLink[]> {
    const { links, clock } = this.dependencies
    const sinceDay = windowStartDay({ now: clock.now(), days: CLICK_STATS_WINDOW_DAYS })
    const [stored, recent] = await Promise.all([links.list(params), links.countClicksSince({ ...params, sinceDay })])
    return stored.map((link) => withStats(link, recent.get(link.id) ?? 0))
  }
}

export class CreateLinkUseCase {
  constructor(private readonly dependencies: LinkHubDependencies) {}

  async execute(params: CompanyReference & { readonly input: CreateLinkInput }): Promise<HubLink> {
    const { links, config } = this.dependencies
    const data = createLinkSchema.parse(params.input)
    const limit = config.maxLinks ?? LINK_LIMITS.DEFAULT_MAX_LINKS
    const total = await links.count(params)
    if (total >= limit) throw new LinkLimitReachedError(limit)
    // New links go to the end: the owner placed the others on purpose.
    const created = await links.create({ companyId: params.companyId, data, sortOrder: total })
    return withStats(created, 0)
  }
}

export class UpdateLinkUseCase {
  constructor(private readonly dependencies: LinkHubDependencies) {}

  async execute(params: LinkReference & { readonly input: UpdateLinkInput }): Promise<HubLink> {
    const { links, clock } = this.dependencies
    const data = updateLinkSchema.parse(params.input)
    const now = clock.now()
    const updated = await links.update({ companyId: params.companyId, id: params.id, data, now })
    if (!updated) throw new LinkNotFoundError(params.id)
    const sinceDay = windowStartDay({ now, days: CLICK_STATS_WINDOW_DAYS })
    const recent = await links.countClicksSince({ companyId: params.companyId, sinceDay })
    return withStats(updated, recent.get(updated.id) ?? 0)
  }
}

export class RemoveLinkUseCase {
  constructor(private readonly dependencies: LinkHubDependencies) {}

  async execute(params: LinkReference): Promise<void> {
    const isRemoved = await this.dependencies.links.remove(params)
    if (!isRemoved) throw new LinkNotFoundError(params.id)
  }
}

export class ReorderLinksUseCase {
  constructor(private readonly dependencies: LinkHubDependencies) {}

  async execute(params: CompanyReference & { readonly input: ReorderLinksInput }): Promise<void> {
    const { ids } = reorderLinksSchema.parse(params.input)
    const current = await this.dependencies.links.list(params)
    const currentIds = new Set(current.map((link) => link.id))
    const isSameSet =
      ids.length === currentIds.size && new Set(ids).size === ids.length && ids.every((id) => currentIds.has(id))
    if (!isSameSet) throw new InvalidLinkOrderError()
    await this.dependencies.links.reorder({ companyId: params.companyId, ids })
  }
}
