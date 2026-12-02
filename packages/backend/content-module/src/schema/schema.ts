/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { sql } from 'drizzle-orm'
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  primaryKey,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import type { CommunityRevision } from '@adatechnology/content-contracts'

// O driver bun-sql grava o `jsonb` do Drizzle como string JSON (escalar): `->>` e `@>` não enxergam as chaves.
// Aqui o texto passa por `::text::jsonb` (o Bun recodifica string enviada a parâmetro jsonb) e a leitura aceita as duas formas (linhas antigas seguem escalar).
const jsonbObject = <TObject extends object>(name: string) =>
  customType<{ data: TObject; driverData: string | TObject }>({
    dataType: () => 'jsonb',
    toDriver: (value) => sql`${JSON.stringify(value)}::text::jsonb` as unknown as string,
    fromDriver: (value) => (typeof value === 'string' ? (JSON.parse(value) as TObject) : value),
  })(name)

// Schema Postgres dedicado — o módulo nunca escreve no `public` do host.
export const contentSchema = pgSchema('content')

// `status` em varchar e não ENUM nativo; os valores espelham `POST_STATUS` do contracts. Tamanho 16
// por causa de `pending_review` (14 caracteres).
export const posts = contentSchema.table(
  'posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    shortId: varchar('short_id', { length: 6 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    excerpt: varchar('excerpt', { length: 500 }),
    body: text('body').notNull().default(''),
    coverImageUrl: varchar('cover_image_url', { length: 2048 }),
    coverImageAlt: varchar('cover_image_alt', { length: 300 }),
    tags: text('tags').array().notNull().default([]),
    tagLabels: jsonb('tag_labels').$type<Record<string, string>>().notNull().default({}),
    status: varchar('status', { length: 16 }).notNull().default('draft'),
    isTemplate: boolean('is_template').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    authorName: varchar('author_name', { length: 120 }),
    seoTitle: varchar('seo_title', { length: 200 }),
    seoDescription: varchar('seo_description', { length: 320 }),
    canonicalUrl: varchar('canonical_url', { length: 2048 }),
    readingTimeMinutes: integer('reading_time_minutes').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    // Comunidade: linhas antigas leem `staff`. Valores de `origin` espelham `POST_ORIGIN`.
    origin: varchar('origin', { length: 12 }).notNull().default('staff'),
    authorAccountId: varchar('author_account_id', { length: 64 }),
    authorDisplayName: varchar('author_display_name', { length: 80 }),
    // `YYYY-MM`, retrato da porta no primeiro envio.
    authorReferenceMonth: varchar('author_reference_month', { length: 7 }),
    reviewNote: varchar('review_note', { length: 500 }),
    termsAcceptedAt: timestamp('terms_accepted_at', { withTimezone: true }),
    // Versão dos termos aceita no último envio (`ContentModuleConfig.termsVersion`); linhas antigas ficam nulas.
    termsVersion: varchar('terms_version', { length: 32 }),
    // Ordem da fila de moderação.
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    // Edição de post publicado, à parte até a aprovação; forma validada por `communityRevisionSchema`.
    pendingRevision: jsonbObject<CommunityRevision>('pending_revision'),
  },
  (table) => [
    // Sem `where deleted_at`: excluir é arquivar, e o slug arquivado continua reservado — reusá-lo
    // faria um link antigo (já compartilhado) abrir outro post.
    uniqueIndex('idx_posts_company_slug').on(table.companyId, table.slug),
    uniqueIndex('idx_posts_company_short_id').on(table.companyId, table.shortId),
    // Serve a listagem pública: empresa + status + ordem por data.
    index('idx_posts_company_status_published').on(table.companyId, table.status, table.publishedAt),
    index('idx_posts_company_origin_status_published').on(
      table.companyId,
      table.origin,
      table.status,
      table.publishedAt,
    ),
    // Serve o limite diário: posts do autor na janela de 24 h.
    index('idx_posts_community_author_created')
      .on(table.companyId, table.authorAccountId, table.createdAt)
      .where(sql`"origin" = 'community'`),
    index('idx_posts_moderation_queue')
      .on(table.companyId, table.submittedAt)
      .where(sql`"status" = 'pending_review' OR "pending_revision" IS NOT NULL`),
    index('idx_posts_tags').using('gin', table.tags),
    // Serve o `publishDue`: só linha agendada entra, então o índice fica minúsculo.
    index('idx_posts_due')
      .on(table.publishedAt)
      .where(sql`"status" = 'scheduled'`),
  ],
)

export type PostRow = typeof posts.$inferSelect
export type NewPostRow = typeof posts.$inferInsert

// `frequency` em varchar (weekly | monthly), sem ENUM nativo. Posts nunca são apagados, então a
// chave estrangeira para o modelo não precisa de ON DELETE.
export const recurrenceRules = contentSchema.table(
  'recurrence_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => posts.id),
    frequency: varchar('frequency', { length: 10 }).notNull(),
    // Dia do mês da primeira execução: mensal em 31 cai no último dia dos meses curtos e volta ao 31.
    anchorDay: integer('anchor_day').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }).notNull(),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    lastPostId: uuid('last_post_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_recurrence_company').on(table.companyId),
    index('idx_recurrence_due')
      .on(table.nextRunAt)
      .where(sql`"is_active"`),
  ],
)

export type RecurrenceRow = typeof recurrenceRules.$inferSelect
export type NewRecurrenceRow = typeof recurrenceRules.$inferInsert

// Slugs que o post já teve: o link antigo continua abrindo o post (e o host o redireciona ao canônico).
export const postFormerSlugs = contentSchema.table(
  'post_former_slugs',
  {
    companyId: uuid('company_id').notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.companyId, table.slug] })],
)

// Sem linha = `DEFAULT_CONTENT_SETTINGS`. Os padrões aqui repetem os do contracts para o SQL puro.
export const contentSettings = contentSchema.table('content_settings', {
  companyId: uuid('company_id').primaryKey(),
  communityModeration: varchar('community_moderation', { length: 8 }).notNull().default('before'),
  communityDailyLimit: integer('community_daily_limit').notNull().default(3),
  maxImagesPerPost: integer('max_images_per_post').notNull().default(12),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type ContentSettingsRow = typeof contentSettings.$inferSelect

// Sem IP e sem identidade de quem denunciou, de propósito.
export const postReports = contentSchema.table(
  'post_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id),
    reason: varchar('reason', { length: 300 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: varchar('resolved_by', { length: 64 }),
  },
  (table) => [
    index('idx_post_reports_open')
      .on(table.companyId, table.createdAt)
      .where(sql`"resolved_at" IS NULL`),
  ],
)

export type PostReportRow = typeof postReports.$inferSelect

// Foto enviada pelo hóspede: só URL registrada aqui pode entrar no corpo de post da comunidade.
export const communityImages = contentSchema.table(
  'community_images',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    accountId: varchar('account_id', { length: 64 }).notNull(),
    storageKey: varchar('storage_key', { length: 512 }).notNull(),
    url: varchar('url', { length: 2048 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_community_images_company_url').on(table.companyId, table.url),
    index('idx_community_images_account').on(table.companyId, table.accountId, table.createdAt),
  ],
)

export type CommunityImageRow = typeof communityImages.$inferSelect
