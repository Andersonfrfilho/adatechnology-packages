/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type {
  ClockPort,
  ContentHooks,
  ContentImageStoragePort,
  ContentModuleConfig,
  ContentSettings,
  LoggerPort,
  CommunityAuthorPort,
  PostCounts,
  PostOriginFilter,
  PostSortField,
  PostStatus,
  ReportStatus,
  TagCount,
} from '@adatechnology/content-contracts'

import type { NewPostRow, PostReportRow, PostRow, NewRecurrenceRow, RecurrenceRow } from '../schema/schema'

/** Denúncia mais o título e o slug do post, vindos de um join na mesma consulta. */
export type PostReportListRow = PostReportRow & { readonly postTitle: string; readonly postSlug: string }

export type PostPage = { readonly rows: readonly PostRow[]; readonly total: number }

export type PostAdminListQuery = {
  readonly companyId: string
  readonly page: number
  readonly pageSize: number
  readonly status?: PostStatus
  /** Basta o post ter UMA das tags. */
  readonly tags?: readonly string[]
  readonly search?: string
  readonly isTemplate?: boolean
  /** Ausente = `staff`. */
  readonly origin?: PostOriginFilter
  readonly sort?: PostSortField
  readonly order?: 'asc' | 'desc'
  readonly now: Date
}

export type PostPublicListQuery = {
  readonly companyId: string
  readonly now: Date
  readonly page: number
  readonly pageSize: number
  readonly tag?: string
  /** Ausente = `staff` (feed e sitemap dependem disso). */
  readonly origin?: PostOriginFilter
}

/** Estado em que o chamador leu o post: a escrita só vale se ele continua assim (0 linhas = mudou no meio). */
export type PostExpectedState = { readonly status?: string; readonly updatedAt?: Date }

/**
 * Porta de persistência dos use-cases. `PostRepository` é a implementação Drizzle; os testes usam
 * o dublê em memória de `testing/`. Toda operação recebe `companyId` — não existe leitura sem empresa.
 */
export interface PostStorePort {
  create(values: NewPostRow): Promise<PostRow>
  findById(params: { readonly companyId: string; readonly id: string }): Promise<PostRow | undefined>
  findBySlug(params: { readonly companyId: string; readonly slug: string }): Promise<PostRow | undefined>
  findByShortId(params: { readonly companyId: string; readonly shortId: string }): Promise<PostRow | undefined>
  findPublicByShortId(params: {
    readonly companyId: string
    readonly shortId: string
    readonly now: Date
  }): Promise<PostRow | undefined>
  /** Post público que já teve este slug (link antigo). */
  findPublicByFormerSlug(params: {
    readonly companyId: string
    readonly slug: string
    readonly now: Date
  }): Promise<PostRow | undefined>
  /** Mesma condição pública dos outros `findPublic*`: rascunho, em análise e recusado respondem `undefined`. */
  findPublicById(params: {
    readonly companyId: string
    readonly id: string
    readonly now: Date
  }): Promise<PostRow | undefined>
  recordFormerSlug(params: {
    readonly companyId: string
    readonly postId: string
    readonly slug: string
  }): Promise<void>
  findPublicBySlug(params: {
    readonly companyId: string
    readonly slug: string
    readonly now: Date
  }): Promise<PostRow | undefined>
  /** Com `expected`, só grava se o post ainda tem esse estado; sem correspondência devolve `undefined`, como post ausente. */
  update(params: {
    readonly companyId: string
    readonly id: string
    readonly values: Partial<NewPostRow>
    readonly expected?: PostExpectedState
  }): Promise<PostRow | undefined>
  listForAdmin(query: PostAdminListQuery): Promise<PostPage>
  listPublic(query: PostPublicListQuery): Promise<PostPage>
  countByStatus(params: {
    readonly companyId: string
    readonly now: Date
    readonly origin?: PostOriginFilter
  }): Promise<PostCounts>
  /**
   * Marca como publicado (sem tocar `updated_at`) até `limit` posts agendados vencidos, de qualquer
   * empresa, e devolve só o que ESTA chamada marcou. Atômico e seguro com execuções concorrentes
   * (`FOR UPDATE SKIP LOCKED` no Postgres): dois ciclos nunca marcam nem notificam o mesmo post.
   */
  claimDueScheduled(params: { readonly now: Date; readonly limit: number }): Promise<readonly PostRow[]>
  listTags(params: { readonly companyId: string; readonly publicAt?: Date }): Promise<readonly TagCount[]>
}

/** Persistência das regras de recorrência. Mesma regra: toda operação do painel recebe `companyId`. */
export interface RecurrenceStorePort {
  create(values: NewRecurrenceRow): Promise<RecurrenceRow>
  findById(params: { readonly companyId: string; readonly id: string }): Promise<RecurrenceRow | undefined>
  list(params: { readonly companyId: string }): Promise<readonly RecurrenceRow[]>
  update(params: {
    readonly companyId: string
    readonly id: string
    readonly values: Partial<NewRecurrenceRow>
  }): Promise<RecurrenceRow | undefined>
  remove(params: { readonly companyId: string; readonly id: string }): Promise<boolean>
  /**
   * Trava (`FOR UPDATE SKIP LOCKED`) até `limit` regras ativas vencidas, de qualquer empresa, e roda
   * `handle` para cada uma na mesma transação: o que `handle` devolver vira o novo estado da regra.
   * Falha em `handle` desfaz só a regra dela e a deixa vencida para o próximo ciclo.
   */
  processDue(params: {
    readonly now: Date
    readonly limit: number
    readonly handle: (rule: RecurrenceRow) => Promise<Partial<NewRecurrenceRow>>
  }): Promise<number>
}

export type CommunityCreateOutcome =
  { readonly isLimited: false; readonly row: PostRow } | { readonly isLimited: true; readonly freesUpAt: Date }

export type CommunityImageOutcome =
  { readonly isLimited: false } | { readonly isLimited: true; readonly freesUpAt: Date }

/**
 * Persistência da comunidade (posts do hóspede, fotos enviadas e configuração). O limite diário e o
 * insert acontecem na MESMA transação, sob trava por (empresa, conta): sem ela, requisições paralelas
 * passariam todas pela contagem antes de qualquer uma gravar.
 */
export interface CommunityStorePort {
  /** Conta os posts da comunidade da conta nas últimas 24 h (qualquer status, arquivados inclusive) e insere. */
  createWithDailyLimit(params: {
    readonly values: NewPostRow
    readonly accountId: string
    readonly limit: number
    readonly now: Date
  }): Promise<CommunityCreateOutcome>
  /** Posts da conta, sem arquivados, o mais recentemente editado primeiro. */
  listByAuthor(params: {
    readonly companyId: string
    readonly accountId: string
    readonly page: number
    readonly pageSize: number
  }): Promise<PostPage>
  /** Sem linha da empresa, devolve `DEFAULT_CONTENT_SETTINGS`. */
  getSettings(params: { readonly companyId: string }): Promise<ContentSettings>
  /** Dentre `urls`, as que esta conta enviou nesta empresa. */
  findOwnedImageUrls(params: {
    readonly companyId: string
    readonly accountId: string
    readonly urls: readonly string[]
  }): Promise<readonly string[]>
  /**
   * Registra a foto SE a conta ainda está abaixo de `cap` envios na janela de 24 h; a contagem e o insert
   * acontecem na mesma transação, sob trava por (empresa, conta), como em `createWithDailyLimit`.
   */
  recordImageWithDailyCap(params: {
    readonly companyId: string
    readonly accountId: string
    readonly storageKey: string
    readonly url: string
    readonly createdAt: Date
    readonly cap: number
  }): Promise<CommunityImageOutcome>
  /** Instantes dos envios da conta desde `since`, do mais antigo ao mais novo. */
  listRecentImageDates(params: {
    readonly companyId: string
    readonly accountId: string
    readonly since: Date
  }): Promise<readonly Date[]>
  upsertSettings(params: {
    readonly companyId: string
    readonly settings: ContentSettings
    readonly now: Date
  }): Promise<ContentSettings>
  createReport(params: {
    readonly companyId: string
    readonly postId: string
    readonly reason: string
    readonly now: Date
  }): Promise<PostReportRow>
  /** Mais recentes primeiro. */
  listReports(params: {
    readonly companyId: string
    readonly status: ReportStatus
    readonly page: number
    readonly pageSize: number
  }): Promise<{ readonly rows: readonly PostReportListRow[]; readonly total: number }>
  /** Idempotente: denúncia já resolvida volta como está, sem trocar quem resolveu. `undefined` = não existe. */
  resolveReport(params: {
    readonly companyId: string
    readonly id: string
    readonly actorUserId: string
    readonly now: Date
  }): Promise<PostReportRow | undefined>
  /** Denúncias abertas por post, numa consulta só; post sem denúncia não aparece no mapa. */
  countOpenReports(params: {
    readonly companyId: string
    readonly postIds: readonly string[]
  }): Promise<ReadonlyMap<string, number>>
}

export type ContentDependencies = {
  readonly posts: PostStorePort
  readonly recurrences: RecurrenceStorePort
  readonly config: ContentModuleConfig
  readonly clock: ClockPort
  readonly hooks?: ContentHooks
  readonly imageStorage?: ContentImageStoragePort
  readonly logger?: LoggerPort
  readonly communityAuthor?: CommunityAuthorPort
  readonly community?: CommunityStorePort
}
