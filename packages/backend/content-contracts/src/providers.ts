/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Portas e configuração do módulo. Tudo opcional: sem storage, a capa é só URL; sem feed, as rotas
 * de RSS/Atom/sitemap não sobem. Capacidade por ausência, nunca por flag.
 */

import type { CommunityModeration, Post, PostStatus } from './content.types'

/**
 * Mesma forma do `ProductImageStoragePort` do catálogo, de propósito: o storage S3 que o host já
 * usa para produto (`catalog-image-storage-provider`) encaixa aqui sem adaptador.
 */
export interface ContentImageStoragePort {
  upload(params: {
    readonly buffer: Uint8Array
    readonly mimeType: string
    readonly key: string
  }): Promise<{ readonly url: string; readonly key: string }>
  delete?(key: string): Promise<void>
}

export interface ClockPort {
  now(): Date
}

export type LogMeta = Readonly<Record<string, unknown>>

export interface LoggerPort {
  debug(message: string, meta?: LogMeta): void
  info(message: string, meta?: LogMeta): void
  warn(message: string, meta?: LogMeta): void
  error(message: string, meta?: LogMeta): void
}

export const POST_EVENT = {
  CREATED: 'created',
  UPDATED: 'updated',
  PUBLISHED: 'published',
  UNPUBLISHED: 'unpublished',
  ARCHIVED: 'archived',
  REPUBLISHED: 'republished',
} as const
export type PostEventType = (typeof POST_EVENT)[keyof typeof POST_EVENT]

export type PostChangedEvent = {
  readonly type: PostEventType
  readonly post: Post
}

export type CommunitySubmissionKind = 'new' | 'revision'

/** Só ids e enums: nunca nome exibido, título ou corpo (vão para sino, e-mail e log do host). */
export type CommunityPostSubmittedEvent = {
  readonly companyId: string
  readonly postId: string
  readonly authorAccountId: string
  readonly kind: CommunitySubmissionKind
  readonly moderation: CommunityModeration
  /** Versão dos termos aceita neste envio (`ContentModuleConfig.termsVersion`), para a auditoria do host. */
  readonly termsVersion?: string
}

export type CommunityReviewDecision = 'approved' | 'rejected' | 'unpublished' | 'archived'
export type CommunityReviewTarget = 'post' | 'revision'

export type CommunityPostReviewedEvent = {
  readonly companyId: string
  readonly postId: string
  readonly authorAccountId: string
  readonly decision: CommunityReviewDecision
  readonly target: CommunityReviewTarget
  readonly actorUserId: string
  readonly statusBefore: PostStatus
  readonly statusAfter: PostStatus
}

export type PostReportedEvent = {
  readonly companyId: string
  readonly postId: string
  readonly reportId: string
}

export type ContentHooks = {
  /**
   * Depois de cada escrita. Uso típico: purgar cache de CDN, revalidar a página estática do post,
   * avisar assinantes. Erro aqui é logado e não desfaz a escrita.
   */
  readonly onPostChanged?: (event: PostChangedEvent) => void | Promise<void>
  /** Envio ou reenvio de post da comunidade. Uso típico: avisar a equipe (sino). */
  readonly onCommunityPostSubmitted?: (event: CommunityPostSubmittedEvent) => void | Promise<void>
  /** Decisão da equipe. Uso típico: e-mail ao autor e auditoria com origem painel. */
  readonly onCommunityPostReviewed?: (event: CommunityPostReviewedEvent) => void | Promise<void>
  readonly onPostReported?: (event: PostReportedEvent) => void | Promise<void>
}

/** Quem está logado no host e de que empresa; o módulo nunca vê credencial nem sessão. */
export type CommunityAuthorIdentity = {
  readonly companyId: string
  readonly accountId: string
  /** Nome sugerido ao autor; ele pode trocar por outro ao escrever. */
  readonly defaultDisplayName: string
}

/** `referenceMonth` (`YYYY-MM`) é o mês da estadia/compra que habilitou o autor, quando o host sabe. */
export type CommunityEligibility =
  { readonly eligible: false } | { readonly eligible: true; readonly referenceMonth?: string }

/** O handler só recebe cabeçalhos (`RequestContext`): a porta resolve a sessão a partir deles. */
export interface CommunityAuthorPort {
  resolveAuthor(params: {
    readonly headers: Readonly<Record<string, string>>
  }): Promise<CommunityAuthorIdentity | undefined>
  /** Chamada em toda requisição de comunidade, não só na criação: elegibilidade pode ser perdida. */
  checkEligibility(params: { readonly companyId: string; readonly accountId: string }): Promise<CommunityEligibility>
}

export type ContentFeedConfig = {
  /** Endereço público do site, absoluto (`https://exemplo.com`). */
  readonly siteUrl: string
  readonly title: string
  readonly description?: string
  readonly language?: string
  /** Caminho do post no site, com `{slug}` e, opcional, `{shortId}` (ex.: `/novidades/{shortId}-{slug}`). Padrão: `/blog/{slug}`. */
  readonly postPathTemplate?: string
  /** Quantos posts recentes entram no feed. Padrão: 20. */
  readonly itemLimit?: number
  /** Inclui o corpo renderizado no feed (`content:encoded`). Padrão: `true`. */
  readonly includeContent?: boolean
}

export type ContentModuleConfig = {
  /**
   * Escopos aceitos nas rotas de administração. Padrão: `['content:admin']`. Lista vazia aceita
   * qualquer identidade autenticada que traga ao menos um escopo (regra do `module-http`).
   */
  readonly adminScopes?: readonly string[]
  /** Cabeçalho `Cache-Control` das respostas públicas. */
  readonly publicCacheControl?: string
  readonly feed?: ContentFeedConfig
  readonly wordsPerMinute?: number
  /** Versão dos termos de uso da comunidade, gravada em cada envio. Padrão: `'2'`. Mude ao reescrever os termos. */
  readonly termsVersion?: string
  /** Slug automático (quando o autor não informa). Padrão: até 60 caracteres, sem palavras de ligação do pt-BR. */
  readonly slug?: { readonly maxLength?: number; readonly stopWords?: readonly string[] | false }
}

export const DEFAULT_ADMIN_SCOPES: readonly string[] = ['content:admin']
export const DEFAULT_PUBLIC_CACHE_CONTROL = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
