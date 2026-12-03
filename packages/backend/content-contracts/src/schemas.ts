/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Schemas de fronteira. `.strict()` em todo corpo: campo desconhecido é recusado, para que um
 * `status` ou `companyId` enviado no corpo nunca passe calado por cima da regra do use-case.
 */

import { z } from 'zod'

import {
  COMMUNITY_MODERATIONS,
  COMMUNITY_REVISION_STATE,
  POST_STATUSES,
  RECURRENCE_FREQUENCIES,
  type CommunityModeration,
  type PostStatus,
  type RecurrenceFrequency,
} from './content.types'
import { isValidSlug, SLUG_MAX_LENGTH } from './slugify'
import { TAG_MAX_LENGTH, TAGS_MAX_COUNT } from './tags'

export const POST_LIMITS = {
  TITLE: 200,
  EXCERPT: 500,
  BODY: 100_000,
  URL: 2048,
  IMAGE_ALT: 300,
  AUTHOR_NAME: 120,
  SEO_TITLE: 200,
  SEO_DESCRIPTION: 320,
  SEARCH: 120,
  ADMIN_PAGE_SIZE: 100,
  PUBLIC_PAGE_SIZE: 50,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 40,
  REVIEW_NOTE: 500,
  REPORT_REASON_MIN: 3,
  REPORT_REASON_MAX: 300,
  BULK_IDS: 100,
} as const

export const POST_ORIGIN_FILTERS = ['staff', 'community', 'all'] as const
export type PostOriginFilter = (typeof POST_ORIGIN_FILTERS)[number]

/** Padrão `staff`: quem já consome a lista continua vendo exatamente o que via antes da comunidade. */
const originFilterSchema = z.enum(POST_ORIGIN_FILTERS).default('staff')

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(SLUG_MAX_LENGTH)
  .refine(isValidSlug, { message: 'Use letras minúsculas, números e hífen.' })

/** Só http(s): `javascript:` numa capa ou no canonical viraria `<a href>` ou `<link>` no site. */
export const httpUrlSchema = z
  .string()
  .trim()
  .max(POST_LIMITS.URL)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), { message: 'Use um endereço http(s).' })

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional()

export const postFieldsSchema = z.object({
  title: z.string().trim().min(1).max(POST_LIMITS.TITLE),
  slug: slugSchema.optional(),
  excerpt: optionalText(POST_LIMITS.EXCERPT),
  body: z.string().max(POST_LIMITS.BODY).default(''),
  coverImageUrl: httpUrlSchema.nullable().optional(),
  coverImageAlt: optionalText(POST_LIMITS.IMAGE_ALT),
  tags: z.array(z.string().trim().min(1).max(TAG_MAX_LENGTH)).max(TAGS_MAX_COUNT).optional(),
  /** Rótulo de exibição por tag (chave = tag normalizada). Sem rótulo, vale o texto digitado. */
  tagLabels: z.record(z.string().trim().min(1).max(TAG_MAX_LENGTH)).optional(),
  authorName: optionalText(POST_LIMITS.AUTHOR_NAME),
  seoTitle: optionalText(POST_LIMITS.SEO_TITLE),
  seoDescription: optionalText(POST_LIMITS.SEO_DESCRIPTION),
  canonicalUrl: httpUrlSchema.nullable().optional(),
})

export const createPostSchema = postFieldsSchema.strict()
export type CreatePostInput = z.input<typeof createPostSchema>

export const updatePostSchema = postFieldsSchema
  .extend({ body: z.string().max(POST_LIMITS.BODY) })
  .partial()
  .strict()
export type UpdatePostInput = z.input<typeof updatePostSchema>

/** Sem `publishedAt`, publica agora. Com data futura, agenda; com data passada, publica retroativo. */
export const publishPostSchema = z.object({ publishedAt: z.string().datetime({ offset: true }).optional() }).strict()
export type PublishPostInput = z.input<typeof publishPostSchema>

const pageSchema = z.coerce.number().int().min(1).max(10_000).default(1)

export const POST_SORT_FIELDS = ['title', 'status', 'publishedAt', 'updatedAt'] as const
export type PostSortField = (typeof POST_SORT_FIELDS)[number]

export const listPostsQuerySchema = z.object({
  page: pageSchema,
  pageSize: z.coerce.number().int().min(1).max(POST_LIMITS.ADMIN_PAGE_SIZE).default(20),
  status: z.enum(POST_STATUSES as [PostStatus, ...PostStatus[]]).optional(),
  /** Uma tag, ou várias separadas por vírgula (basta ter UMA delas). */
  tag: z
    .string()
    .trim()
    .min(1)
    .max(TAG_MAX_LENGTH * TAGS_MAX_COUNT)
    .optional(),
  search: z.string().trim().min(1).max(POST_LIMITS.SEARCH).optional(),
  /** Padrão: `updatedAt` (o que o painel mexeu por último). */
  sort: z.enum(POST_SORT_FIELDS).default('updatedAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  /** `true`: só modelos. Ausente/`false`: só posts (modelo nunca aparece misturado na lista). */
  isTemplate: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => value === true || value === 'true')
    .optional(),
  origin: originFilterSchema,
})
export type ListPostsQuery = z.output<typeof listPostsQuerySchema>

/** `origin` ausente: `staff`, como era antes da comunidade. Com `all`, soma as duas origens. */
export const countPostsQuerySchema = z.object({ origin: originFilterSchema })
export type CountPostsQuery = z.output<typeof countPostsQuerySchema>

export const listPublishedPostsQuerySchema = z.object({
  page: pageSchema,
  pageSize: z.coerce.number().int().min(1).max(POST_LIMITS.PUBLIC_PAGE_SIZE).default(10),
  tag: z.string().trim().min(1).max(TAG_MAX_LENGTH).optional(),
  origin: originFilterSchema,
})
export type ListPublishedPostsQuery = z.output<typeof listPublishedPostsQuerySchema>

const isoInstant = z.string().datetime({ offset: true })

/** `title` ausente: o modelo herda o título do post de origem. */
export const saveAsTemplateSchema = z
  .object({ title: z.string().trim().min(1).max(POST_LIMITS.TITLE).optional() })
  .strict()
export type SaveAsTemplateInput = z.input<typeof saveAsTemplateSchema>

export const createFromTemplateSchema = z
  .object({ title: z.string().trim().min(1).max(POST_LIMITS.TITLE).optional(), slug: slugSchema.optional() })
  .strict()
export type CreateFromTemplateInput = z.input<typeof createFromTemplateSchema>

/** Sem `publishedAt`, usa agora. Data futura é recusada: o post sairia do ar até lá. */
export const republishPostSchema = z.object({ publishedAt: isoInstant.optional() }).strict()
export type RepublishPostInput = z.input<typeof republishPostSchema>

export const createRecurrenceSchema = z
  .object({
    templateId: z.string().uuid(),
    frequency: z.enum(RECURRENCE_FREQUENCIES as [RecurrenceFrequency, ...RecurrenceFrequency[]]),
    /** Primeira publicação automática. */
    startsAt: isoInstant,
  })
  .strict()
export type CreateRecurrenceInput = z.input<typeof createRecurrenceSchema>

export const updateRecurrenceSchema = z
  .object({ isActive: z.boolean().optional(), nextRunAt: isoInstant.optional() })
  .strict()
export type UpdateRecurrenceInput = z.input<typeof updateRecurrenceSchema>

/** Nome exibido no post: sem contato nem link, que expõem o hóspede e viram spam. */
export const communityDisplayNameSchema = z
  .string()
  .trim()
  .min(POST_LIMITS.DISPLAY_NAME_MIN)
  .max(POST_LIMITS.DISPLAY_NAME_MAX)
  .refine((value) => !value.includes('@') && !/\d{5,}/.test(value) && !/http/i.test(value), {
    message: 'O nome não pode ter e-mail, telefone ou endereço de site.',
  })

const communityFieldsSchema = z.object({
  title: z.string().trim().min(1).max(POST_LIMITS.TITLE),
  body: z.string().max(POST_LIMITS.BODY),
  excerpt: optionalText(POST_LIMITS.EXCERPT),
  displayName: communityDisplayNameSchema.optional(),
})

/** Sem capa, slug, tags nem status: a capa é a 1ª imagem do corpo e o resto é decisão da equipe. */
export const createCommunityPostSchema = communityFieldsSchema.strict()
export type CreateCommunityPostInput = z.input<typeof createCommunityPostSchema>

export const updateCommunityPostSchema = communityFieldsSchema.partial().strict()
export type UpdateCommunityPostInput = z.input<typeof updateCommunityPostSchema>

export const submitCommunityPostSchema = z.object({ termsAccepted: z.boolean() }).strict()
export type SubmitCommunityPostInput = z.input<typeof submitCommunityPostSchema>

/** `updatedAt` do post como a equipe o leu: se mudou desde então, a decisão é 409 em vez de valer sobre texto não visto. */
const expectedUpdatedAtSchema = z.string().datetime({ offset: true })

export const approvePostSchema = z.object({ expectedUpdatedAt: expectedUpdatedAtSchema.optional() }).strict()
export type ApprovePostInput = z.input<typeof approvePostSchema>

export const rejectPostSchema = z
  .object({
    note: z.string().trim().min(1).max(POST_LIMITS.REVIEW_NOTE),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict()
export type RejectPostInput = z.input<typeof rejectPostSchema>

export const unpublishCommunityPostSchema = z
  .object({ note: z.string().trim().min(1).max(POST_LIMITS.REVIEW_NOTE).optional() })
  .strict()
export type UnpublishCommunityPostInput = z.input<typeof unpublishCommunityPostSchema>

export const BULK_MODERATION_ACTIONS = ['approve', 'reject', 'unpublish', 'archive'] as const
export type BulkModerationAction = (typeof BULK_MODERATION_ACTIONS)[number]

export const bulkModerationSchema = z
  .object({
    action: z.enum(BULK_MODERATION_ACTIONS),
    ids: z.array(z.string().uuid()).min(1).max(POST_LIMITS.BULK_IDS),
    note: z.string().trim().min(1).max(POST_LIMITS.REVIEW_NOTE).optional(),
    /** Por id: o `updatedAt` que a tela leu. Id sem entrada decide sem a checagem. */
    expectedUpdatedAt: z.record(z.string().uuid(), expectedUpdatedAtSchema).optional(),
  })
  .strict()
export type BulkModerationInput = z.input<typeof bulkModerationSchema>

export const contentSettingsSchema = z
  .object({
    communityModeration: z.enum(COMMUNITY_MODERATIONS as [CommunityModeration, ...CommunityModeration[]]),
    communityDailyLimit: z.number().int().min(1).max(50),
    maxImagesPerPost: z.number().int().min(1).max(30),
  })
  .strict()
export type ContentSettingsInput = z.input<typeof contentSettingsSchema>

export const createPostReportSchema = z
  .object({ reason: z.string().trim().min(POST_LIMITS.REPORT_REASON_MIN).max(POST_LIMITS.REPORT_REASON_MAX) })
  .strict()
export type CreatePostReportInput = z.input<typeof createPostReportSchema>

export const REPORT_STATUSES = ['open', 'resolved'] as const
export type ReportStatus = (typeof REPORT_STATUSES)[number]

export const listPostReportsQuerySchema = z.object({
  page: pageSchema,
  pageSize: z.coerce.number().int().min(1).max(POST_LIMITS.ADMIN_PAGE_SIZE).default(20),
  status: z.enum(REPORT_STATUSES).default('open'),
})
export type ListPostReportsQuery = z.output<typeof listPostReportsQuerySchema>

/** Lida do jsonb `pending_revision`: valida na leitura porque a coluna não tem forma garantida pelo banco. */
export const communityRevisionSchema = z.object({
  title: z.string(),
  excerpt: z.string().nullable(),
  body: z.string(),
  state: z.enum([COMMUNITY_REVISION_STATE.PENDING, COMMUNITY_REVISION_STATE.REJECTED]),
  submittedAt: z.string().datetime({ offset: true }),
})
