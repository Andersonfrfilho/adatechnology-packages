/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { createLinkHubModule } from './LinkHubModule'
export type { LinkHubModule, LinkHubModuleProviders, CreateLinkHubModuleParams } from './LinkHubModule'

export { createLinkHubRoutes } from './http/routes'
export type { CreateLinkHubRoutesParams, PublicCompanyResolverPort } from './http/routes'

export { runLinkHubMigrations, linkHubMigrationsFolder, LINK_HUB_MIGRATIONS_TABLE } from './runMigrations'
export type { RunLinkHubMigrationsParams } from './runMigrations'
export type { LinkHubDatabase, DrizzleMigrateFunction } from './database.types'

export { linkHubSchema, links, linkClickDays } from './schema/schema'
export type { LinkRow, NewLinkRow } from './schema/schema'

export { LinkRepository } from './repositories/LinkRepository'
export type {
  LinkStorePort,
  StoredLink,
  ClockPort,
  LinkHubModuleConfig,
  LinkHubDependencies,
  CompanyReference,
  LinkReference,
} from './use-cases/linkHub.types'

export {
  ListLinksUseCase,
  CreateLinkUseCase,
  UpdateLinkUseCase,
  RemoveLinkUseCase,
  ReorderLinksUseCase,
} from './use-cases/Link.use-cases'
export { ListPublicLinksUseCase, RecordLinkClickUseCase } from './use-cases/PublicLink.use-cases'

export { createInMemoryLinkStore } from './testing/inMemoryLinkStore'
