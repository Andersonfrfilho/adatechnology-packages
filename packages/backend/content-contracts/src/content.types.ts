/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Tipos do trio de conteúdo (blog, novidades, notícias). Nada aqui conhece o app que consome:
 * o vocabulário é "post", e o host decide se chama isso de blog, novidades ou artigos.
 */

/**
 * `scheduled` é publicação com data futura. O post vira público no instante de `publishedAt`
 * sem cron nenhum: a leitura pública compara com o relógio, e a projeção para o contrato já
 * devolve `published` quando o instante passou.
 */
export const POST_STATUS = {
  DRAFT: 'draft',
  SCHEDULED: 'scheduled',
  PUBLISHED: 'published',
  ARCHIVED: 'archived',
  /** Post da comunidade enviado e aguardando a equipe (moderação `before`). */
  PENDING_REVIEW: 'pending_review',
  /** Post da comunidade recusado ou despublicado pela equipe; o autor pode editar e reenviar. */
  REJECTED: 'rejected',
} as const
export type PostStatus = (typeof POST_STATUS)[keyof typeof POST_STATUS]

export const POST_STATUSES: readonly PostStatus[] = Object.values(POST_STATUS)

export function isPostStatus(value: unknown): value is PostStatus {
  return typeof value === 'string' && (POST_STATUSES as readonly string[]).includes(value)
}

/** Quem escreveu: a equipe (painel) ou um hóspede/cliente (comunidade). */
export const POST_ORIGIN = { STAFF: 'staff', COMMUNITY: 'community' } as const
export type PostOrigin = (typeof POST_ORIGIN)[keyof typeof POST_ORIGIN]
export const POST_ORIGINS: readonly PostOrigin[] = Object.values(POST_ORIGIN)

/** `before`: o post só vai ao ar depois de aprovado. `after`: vai ao ar no envio e a equipe modera depois. */
export const COMMUNITY_MODERATION = { BEFORE: 'before', AFTER: 'after' } as const
export type CommunityModeration = (typeof COMMUNITY_MODERATION)[keyof typeof COMMUNITY_MODERATION]
export const COMMUNITY_MODERATIONS: readonly CommunityModeration[] = Object.values(COMMUNITY_MODERATION)

export const COMMUNITY_REVISION_STATE = { PENDING: 'pending', REJECTED: 'rejected' } as const
export type CommunityRevisionState = (typeof COMMUNITY_REVISION_STATE)[keyof typeof COMMUNITY_REVISION_STATE]

/** Edição de um post da comunidade já publicado: fica à parte até a aprovação e o texto no ar continua o anterior. */
export type CommunityRevision = {
  readonly title: string
  readonly excerpt: string | null
  readonly body: string
  readonly state: CommunityRevisionState
  /** ISO 8601. */
  readonly submittedAt: string
}

/** Visão do painel: tudo, inclusive rascunho e campos de operação. */
export type Post = {
  readonly id: string
  readonly companyId: string
  readonly slug: string
  /** Id curto estável (6 caracteres base36): o endereço público é `<shortId>-<slug>`. */
  readonly shortId: string
  readonly title: string
  readonly excerpt: string | null
  /** Markdown. Nunca HTML: a renderização segura fica em `renderMarkdownToHtml`/`parseMarkdown`. */
  readonly body: string
  readonly coverImageUrl: string | null
  readonly coverImageAlt: string | null
  readonly tags: readonly string[]
  /** Rótulo de exibição por tag, só das que diferem do slug: `{ cardapio: 'Cardápio' }`. */
  readonly tagLabels: Readonly<Record<string, string>>
  readonly status: PostStatus
  /** Modelo de post: nunca vai ao ar, só serve de base para posts novos (e para recorrência). */
  readonly isTemplate: boolean
  /** ISO 8601. Em `scheduled`, o instante em que o post fica público. */
  readonly publishedAt: string | null
  readonly authorName: string | null
  readonly seoTitle: string | null
  readonly seoDescription: string | null
  readonly canonicalUrl: string | null
  readonly readingTimeMinutes: number
  readonly createdAt: string
  readonly updatedAt: string
  readonly origin: PostOrigin
  /** Só post da comunidade; `null` na equipe. Identificador opaco da conta do autor no host. */
  readonly authorAccountId: string | null
  readonly authorDisplayName: string | null
  /** `YYYY-MM`: mês da estadia/compra que habilitou o autor, no primeiro envio. */
  readonly authorReferenceMonth: string | null
  readonly reviewNote: string | null
  readonly termsAcceptedAt: string | null
  readonly submittedAt: string | null
  readonly pendingRevision: CommunityRevision | null
  readonly openReportCount: number
}

/** Item de listagem do painel: sem o corpo, que pode ter dezenas de KB por post. */
export type PostSummary = Omit<Post, 'body'>

/**
 * Visão pública: sem `companyId`, sem status e sem nada de operação. Só existe post publicado
 * aqui, então status seria sempre o mesmo valor.
 */
export type PublicPost = {
  readonly id: string
  readonly slug: string
  /** Id curto estável (6 caracteres base36): o endereço público é `<shortId>-<slug>`. */
  readonly shortId: string
  readonly title: string
  readonly excerpt: string | null
  readonly body: string
  readonly coverImageUrl: string | null
  readonly coverImageAlt: string | null
  readonly tags: readonly string[]
  /** Rótulo de exibição por tag, só das que diferem do slug: `{ cardapio: 'Cardápio' }`. */
  readonly tagLabels: Readonly<Record<string, string>>
  readonly publishedAt: string
  readonly updatedAt: string
  readonly authorName: string | null
  readonly seoTitle: string | null
  readonly seoDescription: string | null
  readonly canonicalUrl: string | null
  readonly readingTimeMinutes: number
  readonly origin: PostOrigin
  /** Só post da comunidade. Nunca expõe a conta do autor, a nota da equipe nem revisão pendente. */
  readonly communityAuthor: { readonly displayName: string; readonly referenceMonth: string | null } | null
}

export type PublicPostSummary = Omit<PublicPost, 'body'>

export type TagCount = {
  readonly tag: string
  readonly count: number
}

export type Pagination = {
  readonly total: number
  readonly page: number
  readonly pageSize: number
  readonly totalPages: number
}

export type Paginated<TItem> = {
  readonly data: readonly TItem[]
  readonly pagination: Pagination
}

/** Contagem por aba do painel. `scheduled` e `published` seguem o status que o painel MOSTRA. */
export type PostCounts = {
  readonly published: number
  readonly scheduled: number
  readonly draft: number
  readonly archived: number
  readonly templates: number
  /** Post da comunidade esperando moderação, mais as revisões abertas de posts já publicados. */
  readonly pendingReview: number
  readonly rejected: number
}

/** Visão do próprio autor sobre o seu post da comunidade. Nunca inclui `archived` nem dados de operação. */
export type CommunityPostStatus = 'draft' | 'pending_review' | 'published' | 'rejected'

export type CommunityPost = {
  readonly id: string
  readonly shortId: string
  readonly slug: string
  readonly title: string
  readonly excerpt: string | null
  readonly body: string
  readonly coverImageUrl: string | null
  readonly status: CommunityPostStatus
  readonly displayName: string
  readonly reviewNote: string | null
  readonly pendingRevision: CommunityRevision | null
  readonly publishedAt: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export type ContentSettings = {
  readonly communityModeration: CommunityModeration
  /** Posts novos por conta numa janela móvel de 24 h. */
  readonly communityDailyLimit: number
  /** Fotos por post da comunidade. */
  readonly maxImagesPerPost: number
}

/** Sem linha em `content_settings`, a empresa usa este padrão. */
export const DEFAULT_CONTENT_SETTINGS: ContentSettings = {
  communityModeration: COMMUNITY_MODERATION.BEFORE,
  communityDailyLimit: 3,
  maxImagesPerPost: 12,
}

export type BulkModerationResult = {
  readonly succeeded: readonly string[]
  readonly failed: readonly { readonly id: string; readonly code: string; readonly message: string }[]
}

/** Denúncia de leitor: sem IP e sem identidade de quem denunciou, de propósito. */
export type PostReport = {
  readonly id: string
  readonly postId: string
  readonly reason: string
  readonly createdAt: string
  readonly resolvedAt: string | null
  readonly resolvedBy: string | null
}

/** Referência mínima ao post denunciado, para a lista de denúncias mostrar o título sem outra chamada. */
export type ReportedPostRef = {
  readonly id: string
  readonly title: string
  readonly slug: string
}

/** Denúncia como a lista do painel recebe: com o post denunciado. */
export type PostReportWithPost = PostReport & { readonly post: ReportedPostRef }

export const RECURRENCE_FREQUENCY = { WEEKLY: 'weekly', MONTHLY: 'monthly' } as const
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCY)[keyof typeof RECURRENCE_FREQUENCY]
export const RECURRENCE_FREQUENCIES: readonly RecurrenceFrequency[] = Object.values(RECURRENCE_FREQUENCY)

/** Regra que publica um post novo, copiado de um modelo, a cada semana ou mês. */
export type RecurrenceRule = {
  readonly id: string
  readonly companyId: string
  readonly templateId: string
  readonly templateTitle: string
  readonly frequency: RecurrenceFrequency
  readonly isActive: boolean
  /** ISO 8601. Próxima publicação automática. */
  readonly nextRunAt: string
  readonly lastRunAt: string | null
  readonly lastPostId: string | null
  readonly createdAt: string
}
