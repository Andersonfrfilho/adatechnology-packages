/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { sql } from 'drizzle-orm'
import { boolean, index, integer, jsonb, pgSchema, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core'
import type { AvailabilitySchedule } from '@adatechnology/catalog-contracts'

// Schema Postgres dedicado — o módulo nunca escreve no `public` do host (regra §3).
export const catalogSchema = pgSchema('catalog')

// varchar em vez de ENUM nativo (`code-standart.md` §8); os valores espelham os `const object` do
// `@adatechnology/catalog-contracts`, sem o schema importar o runtime dele.
const COMPANY_ID = uuid('company_id').notNull()
const SYNC_STATUS = varchar('sync_status', { length: 12 })
const SYNC_ERROR = varchar('sync_error', { length: 512 })

export const catalogs = catalogSchema.table(
  'catalogs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: COMPANY_ID,
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    // Na Meta, um catálogo do host vira um *product set* dentro do catálogo da conta.
    externalId: varchar('external_id', { length: 128 }),
    syncStatus: SYNC_STATUS,
    syncError: SYNC_ERROR,
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Parcial: nome liberado de novo depois do soft delete. Sem o `where`, um catálogo excluído
    // bloquearia para sempre a recriação com o mesmo nome.
    uniqueIndex('idx_catalogs_company_name')
      .on(table.companyId, table.name)
      .where(sql`${table.deletedAt} is null`),
    index('idx_catalogs_company_active').on(table.companyId, table.active, table.sortOrder),
  ],
)

export const sections = catalogSchema.table(
  'sections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: COMPANY_ID,
    name: varchar('name', { length: 80 }).notNull(),
    // Nullable de propósito: em restaurante a seção é o posto de produção (cozinha, bar, chapa) e
    // o mesmo posto atende itens de categorias diferentes. Amarrar a catálogo obrigaria a
    // duplicar cada seção por categoria só para exibi-la.
    catalogId: uuid('catalog_id').references(() => catalogs.id, { onDelete: 'set null' }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('idx_sections_company_catalog_name').on(table.companyId, table.catalogId, table.name)],
)

export const products = catalogSchema.table(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: COMPANY_ID,
    // Nullable: produto sem catálogo é rascunho válido — cadastrado pelo leitor de código de
    // barras antes de ser classificado. `NOT NULL` forçaria um catálogo "Sem categoria" fantasma.
    catalogId: uuid('catalog_id').references(() => catalogs.id, { onDelete: 'set null' }),
    sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'set null' }),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    // Centavos inteiros — `numeric` seria mais correto para dinheiro em geral, mas preço de
    // varejo não tem fração de centavo e `integer` remove a classe de bug de ponto flutuante.
    // `null` = preço sob consulta (a coluna era NOT NULL; linhas existentes seguem válidas).
    priceInCents: integer('price_in_cents'),
    // Margem: nunca sai na projeção destinada ao cliente final (ver ProductRepository).
    costPriceInCents: integer('cost_price_in_cents'),
    unit: varchar('unit', { length: 16 }),
    /** Fabricante. Entra na busca por texto junto do nome: quem procura "tio joao" quer o arroz. */
    brand: varchar('brand', { length: 80 }),
    /** Conteudo da embalagem ("1L", "5kg"), separado de `unit` porque distingue itens irmaos. */
    unitSize: varchar('unit_size', { length: 24 }),
    /**
     * Onde o produto fica na loja ("Corredor 3", "Hortifruti"). Texto livre e opcional porque cada
     * loja nomeia o proprio espaco: quem separa le isto para achar o item, entao o valor precisa
     * ser o que esta escrito na placa pendurada no corredor, nao um codigo de enderecamento.
     */
    aisle: varchar('aisle', { length: 60 }),
    /**
     * Como o cliente chama o produto ("guarana" para o refrigerante da marca). E o que faz a busca
     * por texto achar o item pelo nome popular, que raramente e o nome cadastrado.
     */
    aliases: text('aliases').array().notNull().default([]),
    barcode: varchar('barcode', { length: 14 }),
    imageUrl: text('image_url'),
    // Separado da URL porque ela pode ser assinada e expirar; a chave é o que permite reemitir
    // ou apagar o objeto no bucket.
    imageStorageKey: text('image_storage_key'),
    // `null` = estoque não controlado; a disponibilidade vira decisão manual.
    inventory: integer('inventory'),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    availability: varchar('availability', { length: 16 }).notNull().default('in stock'),
    preparationTimeMinutes: integer('preparation_time_minutes'),
    preparationInstructions: text('preparation_instructions'),
    // Dias da semana + janela de horário + fuso (`AvailabilitySchedule`). `null` = sem restrição.
    availabilitySchedule: jsonb('availability_schedule').$type<AvailabilitySchedule>(),
    // Objeto livre do host; o módulo não interpreta o conteúdo.
    attributes: jsonb('attributes').$type<Record<string, unknown>>().notNull().default({}),
    externalId: varchar('external_id', { length: 128 }),
    syncStatus: SYNC_STATUS,
    syncError: SYNC_ERROR,
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Único por empresa e só quando há código — dois GTIN iguais quebram a busca por leitor, mas
    // a maioria dos itens de restaurante não tem código nenhum.
    uniqueIndex('idx_products_company_barcode')
      .on(table.companyId, table.barcode)
      .where(sql`${table.barcode} is not null and ${table.deletedAt} is null`),
    index('idx_products_company_catalog').on(table.companyId, table.catalogId, table.sortOrder),
    // Alimenta o filtro "o que ainda não subiu para a Meta" e a varredura do RetryFailedSyncs.
    index('idx_products_company_sync').on(table.companyId, table.syncStatus),
    // GIN + trigramas para a busca por texto do ProductList. Numa base de supermercado
    // (dezenas de milhares de SKUs), `ILIKE '%termo%'` sem este índice varre a tabela inteira —
    // e btree não serve, porque não atende curinga no início do padrão.
    // A extensão `pg_trgm` é criada na migration; sem ela o índice não pode ser construído.
    // Sobre a expressão sem acento (migration 0003): a busca compara `immutable_unaccent(nome)`,
    // e índice de expressão só serve a query que repete a expressão exata. Os de marca e apelido
    // existem só na migration, como antes.
    index('idx_products_name_trgm_unaccent').using('gin', sql`catalog.immutable_unaccent(${table.name}) gin_trgm_ops`),
  ],
)

export type CatalogRow = typeof catalogs.$inferSelect
export type NewCatalogRow = typeof catalogs.$inferInsert

export type SectionRow = typeof sections.$inferSelect
export type NewSectionRow = typeof sections.$inferInsert

export type ProductRow = typeof products.$inferSelect
export type NewProductRow = typeof products.$inferInsert
