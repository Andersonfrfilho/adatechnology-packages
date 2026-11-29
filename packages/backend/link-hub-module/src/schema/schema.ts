/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

import type { LinkTranslations } from '@adatechnology/link-hub-contracts'

// Dedicated Postgres schema: the module never writes to the host's `public`.
export const linkHubSchema = pgSchema('link_hub')

// `icon` is varchar, not a native ENUM; values mirror `LINK_ICON` in the contracts.
export const links = linkHubSchema.table(
  'links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    title: varchar('title', { length: 80 }).notNull(),
    subtitle: varchar('subtitle', { length: 120 }),
    url: varchar('url', { length: 2048 }).notNull(),
    icon: varchar('icon', { length: 32 }).notNull().default('link'),
    isEnabled: boolean('is_enabled').notNull().default(true),
    isHighlighted: boolean('is_highlighted').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    translations: jsonb('translations').$type<LinkTranslations>().notNull().default({}),
    clickCount: integer('click_count').notNull().default(0),
    lastClickedAt: timestamp('last_clicked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_links_company_order').on(table.companyId, table.sortOrder)],
)

// One row per link and UTC day: "last 30 days" without keeping a row per click (no visitor data at all).
export const linkClickDays = linkHubSchema.table(
  'link_click_days',
  {
    linkId: uuid('link_id')
      .notNull()
      .references(() => links.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    clicks: integer('clicks').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.linkId, table.day] })],
)

export type LinkRow = typeof links.$inferSelect
export type NewLinkRow = typeof links.$inferInsert
