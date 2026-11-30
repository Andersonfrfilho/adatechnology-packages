/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { LinkNotFoundError, localizeLink, type PublicHubLink } from '@adatechnology/link-hub-contracts'

import { toUtcDay } from '../shared/clickDay'
import type { CompanyReference, LinkHubDependencies, LinkReference } from './linkHub.types'

export class ListPublicLinksUseCase {
  constructor(private readonly dependencies: LinkHubDependencies) {}

  async execute(params: CompanyReference & { readonly locale?: string }): Promise<PublicHubLink[]> {
    const stored = await this.dependencies.links.list(params)
    return stored
      .filter((link) => link.isEnabled)
      .map((link) => localizeLink({ link: { ...link, clicks: { total: 0, last30Days: 0 } }, locale: params.locale }))
  }
}

export class RecordLinkClickUseCase {
  constructor(private readonly dependencies: LinkHubDependencies) {}

  async execute(params: LinkReference): Promise<void> {
    const now = this.dependencies.clock.now()
    const isCounted = await this.dependencies.links.recordClick({ ...params, now, day: toUtcDay(now) })
    if (!isCounted) throw new LinkNotFoundError(params.id)
  }
}
