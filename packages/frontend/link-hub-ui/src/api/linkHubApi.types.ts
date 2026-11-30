/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * The screens never call `fetch` themselves: the host passes an implementation (the one from
 * `createLinkHubFetchApi` over the `link-hub-module` routes, a BFF, or a test double).
 */

import type { CreateLinkInput, HubLink, PublicHubLink, UpdateLinkInput } from '@adatechnology/link-hub-contracts'

export interface LinkHubAdminApi {
  listLinks(): Promise<HubLink[]>
  createLink(input: CreateLinkInput): Promise<HubLink>
  updateLink(params: { readonly id: string; readonly input: UpdateLinkInput }): Promise<HubLink>
  removeLink(id: string): Promise<void>
  reorderLinks(ids: readonly string[]): Promise<void>
}

export interface LinkHubPublicApi {
  listPublicLinks(locale?: string): Promise<PublicHubLink[]>
  /** Fire-and-forget; must never block the navigation. */
  recordClick(id: string): void
}
