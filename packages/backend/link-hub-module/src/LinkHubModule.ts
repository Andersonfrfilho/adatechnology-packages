/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Root composition of the link hub (bio links page). Takes the host's Drizzle connection and
 * returns the use-cases; the routes come from `createLinkHubRoutes` over this object.
 */

import { LinkHubConfigMissingError } from '@adatechnology/link-hub-contracts'

import type { LinkHubDatabase } from './database.types'
import { LinkRepository } from './repositories/LinkRepository'
import {
  CreateLinkUseCase,
  ListLinksUseCase,
  RemoveLinkUseCase,
  ReorderLinksUseCase,
  UpdateLinkUseCase,
} from './use-cases/Link.use-cases'
import type { ClockPort, LinkHubDependencies, LinkHubModuleConfig, LinkStorePort } from './use-cases/linkHub.types'
import { ListPublicLinksUseCase, RecordLinkClickUseCase } from './use-cases/PublicLink.use-cases'

export type LinkHubModuleProviders = {
  /** Default: system clock. */
  readonly clock?: ClockPort
  /** Swaps persistence (e.g. `createInMemoryLinkStore` in a host test). Default: Drizzle over `db`. */
  readonly linkStore?: LinkStorePort
}

export type CreateLinkHubModuleParams = {
  readonly db?: LinkHubDatabase
  readonly config?: LinkHubModuleConfig
  readonly providers?: LinkHubModuleProviders
}

export type LinkHubModule = {
  readonly useCases: {
    readonly listLinks: ListLinksUseCase
    readonly createLink: CreateLinkUseCase
    readonly updateLink: UpdateLinkUseCase
    readonly removeLink: RemoveLinkUseCase
    readonly reorderLinks: ReorderLinksUseCase
    readonly listPublicLinks: ListPublicLinksUseCase
    readonly recordLinkClick: RecordLinkClickUseCase
  }
  readonly config: LinkHubModuleConfig
}

const SYSTEM_CLOCK: ClockPort = { now: () => new Date() }

export function createLinkHubModule(params: CreateLinkHubModuleParams): LinkHubModule {
  const config = params.config ?? {}
  if (config.maxLinks !== undefined && !(Number.isInteger(config.maxLinks) && config.maxLinks > 0)) {
    throw new LinkHubConfigMissingError('maxLinks')
  }
  const links = params.providers?.linkStore ?? (params.db ? new LinkRepository(params.db) : undefined)
  if (!links) throw new LinkHubConfigMissingError('db')

  const dependencies: LinkHubDependencies = { links, clock: params.providers?.clock ?? SYSTEM_CLOCK, config }
  return {
    useCases: {
      listLinks: new ListLinksUseCase(dependencies),
      createLink: new CreateLinkUseCase(dependencies),
      updateLink: new UpdateLinkUseCase(dependencies),
      removeLink: new RemoveLinkUseCase(dependencies),
      reorderLinks: new ReorderLinksUseCase(dependencies),
      listPublicLinks: new ListPublicLinksUseCase(dependencies),
      recordLinkClick: new RecordLinkClickUseCase(dependencies),
    },
    config,
  }
}
