/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Schema próprio (`pgSchema('payment')`), como os outros módulos: o host nunca versiona estas
 * tabelas, e o upgrade do pacote não vira migration do produto.
 *
 * A pessoa é `customer_ref`, texto do host (o id do usuário dele), SEM FK: outro schema, outro
 * journal, e o módulo não conhece a tabela de usuários de ninguém. Pode ser nulo: quem paga com um
 * e-mail que ainda não tem conta fica sem dono até entrar com ele.
 */

import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

export const paymentSchema = pgSchema('payment')

export const subscriptions = paymentSchema.table(
  'subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** `null` em single-tenant. */
    companyId: uuid('company_id'),
    customerRef: varchar('customer_ref', { length: 200 }),
    provider: varchar('provider', { length: 40 }).notNull(),
    /** Id da assinatura no provedor (na Hotmart, o código do assinante). */
    externalId: varchar('external_id', { length: 200 }).notNull(),
    customerEmail: varchar('customer_email', { length: 320 }),
    customerName: varchar('customer_name', { length: 255 }),
    planCode: varchar('plan_code', { length: 40 }).notNull(),
    offerCode: varchar('offer_code', { length: 200 }),
    paymentMethod: varchar('payment_method', { length: 20 }),
    status: varchar('status', { length: 20 }).notNull(),
    /** Até quando o último pagamento cobre. Nulo quando o provedor não informa. */
    periodEndsAt: timestamp('period_ends_at', { withTimezone: true }),
    canceledAt: timestamp('canceled_at', { withTimezone: true }),
    /** Data do último evento aplicado: evento mais velho que isto não muda nada. */
    lastEventAt: timestamp('last_event_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_subscriptions_provider_external').on(table.provider, table.externalId),
    index('idx_subscriptions_customer').on(table.companyId, table.customerRef),
    index('idx_subscriptions_email').on(sql`lower(${table.customerEmail})`),
    index('idx_subscriptions_status').on(table.companyId, table.status),
  ],
)

/**
 * Cada webhook recebido, uma vez só: a chave é o id do evento no provedor, que reenvia. Guarda só o
 * que foi traduzido — o corpo cru traz documento, telefone e endereço de quem comprou.
 */
export const paymentEvents = paymentSchema.table(
  'payment_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id'),
    provider: varchar('provider', { length: 40 }).notNull(),
    externalId: varchar('external_id', { length: 200 }).notNull(),
    type: varchar('type', { length: 40 }).notNull(),
    providerEventType: varchar('provider_event_type', { length: 120 }).notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    subscriptionId: uuid('subscription_id').references(() => subscriptions.id, { onDelete: 'set null' }),
    customerRef: varchar('customer_ref', { length: 200 }),
    customerEmail: varchar('customer_email', { length: 320 }),
    offerCode: varchar('offer_code', { length: 200 }),
    transactionId: varchar('transaction_id', { length: 200 }),
    paymentMethod: varchar('payment_method', { length: 20 }),
    amountCents: integer('amount_cents'),
    currency: varchar('currency', { length: 3 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_payment_events_provider_external').on(table.provider, table.externalId),
    index('idx_payment_events_occurred').on(table.companyId, table.occurredAt),
    index('idx_payment_events_subscription').on(table.subscriptionId),
    index('idx_payment_events_transaction').on(table.provider, table.transactionId),
  ],
)

export type SubscriptionRow = typeof subscriptions.$inferSelect
export type PaymentEventRow = typeof paymentEvents.$inferSelect

/**
 * Cobrança avulsa. `reference` é opaca (o host põe `reservation:<id>`, `order:<id>`): o módulo nunca
 * interpreta. Do pagador guarda só nome e e-mail, sem documento nem telefone (`security.md` §1).
 * Valor em centavos inteiros; status só avança (ver `chargeStatus.ts`).
 */
export const charges = paymentSchema.table(
  'charges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantKey: varchar('tenant_key', { length: 200 }).notNull(),
    reference: varchar('reference', { length: 200 }).notNull(),
    purpose: varchar('purpose', { length: 60 }).notNull(),
    /** `pix`, `payment_link`, `boleto` (provedor) ou `desk` (balcão). */
    kind: varchar('kind', { length: 20 }).notNull(),
    /** Débito, dinheiro ou transferência, só quando `kind = 'desk'`. */
    manualMethod: varchar('manual_method', { length: 20 }),
    amountCents: integer('amount_cents').notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    refundedCents: integer('refunded_cents').notNull().default(0),
    status: varchar('status', { length: 20 }).notNull(),
    /** Por que está nesse status quando o nome não diz (`cancelled`, `expired`). */
    statusReason: varchar('status_reason', { length: 60 }),
    provider: varchar('provider', { length: 40 }).notNull(),
    providerChargeId: varchar('provider_charge_id', { length: 200 }),
    providerPaymentId: varchar('provider_payment_id', { length: 200 }),
    paymentMethod: varchar('payment_method', { length: 20 }),
    dueAt: timestamp('due_at', { withTimezone: true }),
    idempotencyKey: varchar('idempotency_key', { length: 200 }).notNull(),
    payerName: varchar('payer_name', { length: 255 }),
    payerEmail: varchar('payer_email', { length: 320 }),
    pixCopyPaste: text('pix_copy_paste'),
    pixQrCodeBase64: text('pix_qr_code_base64'),
    pixTicketUrl: text('pix_ticket_url'),
    paymentUrl: text('payment_url'),
    boletoUrl: text('boleto_url'),
    boletoIdentificationField: varchar('boleto_identification_field', { length: 100 }),
    boletoBarCode: varchar('boleto_bar_code', { length: 100 }),
    recordedBy: varchar('recorded_by', { length: 200 }),
    /** Chave do comprovante no bucket do host; nunca dado pessoal no nome da chave. */
    receiptObjectKey: varchar('receipt_object_key', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_charges_idempotency_key').on(table.tenantKey, table.idempotencyKey),
    check('charges_amount_positive', sql`${table.amountCents} > 0`),
    check(
      'charges_refunded_range',
      sql`${table.refundedCents} >= 0 AND ${table.refundedCents} <= ${table.amountCents}`,
    ),
    check(
      'charges_status_known',
      sql`${table.status} IN ('pending', 'authorized', 'approved', 'failed', 'refunded', 'chargeback')`,
    ),
    index('idx_charges_reference').on(table.tenantKey, table.reference),
    index('idx_charges_provider_charge').on(table.provider, table.providerChargeId),
    index('idx_charges_provider_payment').on(table.provider, table.providerPaymentId),
    index('idx_charges_status').on(table.tenantKey, table.status),
  ],
)

/** Estorno em duas mãos: proposto por uma pessoa, aprovado por outra, só então enviado ao provedor. */
export const chargeRefunds = paymentSchema.table(
  'charge_refunds',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chargeId: uuid('charge_id')
      .notNull()
      .references(() => charges.id, { onDelete: 'restrict' }),
    tenantKey: varchar('tenant_key', { length: 200 }).notNull(),
    amountCents: integer('amount_cents').notNull(),
    reason: varchar('reason', { length: 500 }).notNull(),
    /** `proposed`, `approved`, `sent`, `failed` ou `outcome_unknown`. */
    status: varchar('status', { length: 20 }).notNull(),
    proposedBy: varchar('proposed_by', { length: 200 }).notNull(),
    approvedBy: varchar('approved_by', { length: 200 }),
    providerRefundId: varchar('provider_refund_id', { length: 200 }),
    lastError: varchar('last_error', { length: 500 }),
    lastErrorCode: varchar('last_error_code', { length: 60 }),
    idempotencyKey: varchar('idempotency_key', { length: 200 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_charge_refunds_idempotency_key').on(table.tenantKey, table.idempotencyKey),
    check('charge_refunds_amount_positive', sql`${table.amountCents} > 0`),
    check(
      'charge_refunds_status_known',
      sql`${table.status} IN ('proposed', 'approved', 'sent', 'failed', 'outcome_unknown')`,
    ),
    index('idx_charge_refunds_charge').on(table.chargeId),
  ],
)

/**
 * Webhook de cobrança recebido, uma vez só (`provider` + `event_id`). Guarda o evento já traduzido e o
 * hash do corpo cru; o corpo em si não, porque traz documento e telefone de quem pagou.
 */
export const paymentWebhookEvents = paymentSchema.table(
  'payment_webhook_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantKey: varchar('tenant_key', { length: 200 }).notNull(),
    provider: varchar('provider', { length: 40 }).notNull(),
    eventId: varchar('event_id', { length: 200 }).notNull(),
    payloadHash: varchar('payload_hash', { length: 64 }).notNull(),
    type: varchar('type', { length: 40 }).notNull(),
    providerEventType: varchar('provider_event_type', { length: 120 }).notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    providerObjectId: varchar('provider_object_id', { length: 200 }),
    transactionId: varchar('transaction_id', { length: 200 }),
    reference: varchar('reference', { length: 200 }),
    paymentMethod: varchar('payment_method', { length: 20 }),
    amountCents: integer('amount_cents'),
    currency: varchar('currency', { length: 3 }),
    /** `received`, `applied`, `ignored`, `unmatched` ou `failed`. */
    status: varchar('status', { length: 20 }).notNull(),
    chargeId: uuid('charge_id').references(() => charges.id, { onDelete: 'set null' }),
    attempts: integer('attempts').notNull().default(0),
    lastError: varchar('last_error', { length: 500 }),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    /** Quando o gancho do host rodou sem erro para este evento. */
    hookedAt: timestamp('hooked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('idx_payment_webhook_events_provider_event').on(table.provider, table.eventId),
    index('idx_payment_webhook_events_status').on(table.status, table.receivedAt),
    check(
      'payment_webhook_events_status_known',
      sql`${table.status} IN ('received', 'applied', 'ignored', 'unmatched', 'failed')`,
    ),
  ],
)

export type ChargeRow = typeof charges.$inferSelect
export type ChargeRefundRow = typeof chargeRefunds.$inferSelect
export type PaymentWebhookEventRow = typeof paymentWebhookEvents.$inferSelect

/**
 * Cartão salvo de uma pessoa para a próxima compra. Guarda só o token do provedor (selado pelo host
 * quando ele passa um `tokenCipher`), a bandeira, os 4 últimos dígitos e a validade: nunca o número
 * nem o CVV. `owner_ref` é opaca, do host (`guest:<id>`). Remover apaga o token na hora e deixa só o
 * resumo, para o histórico.
 */
export const savedCards = paymentSchema.table(
  'saved_cards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantKey: varchar('tenant_key', { length: 200 }).notNull(),
    ownerRef: varchar('owner_ref', { length: 200 }).notNull(),
    provider: varchar('provider', { length: 40 }).notNull(),
    /** Token (ou o token selado). Nulo depois de removido. */
    token: text('token'),
    /** SHA-256 do token em claro: acha o mesmo cartão salvo duas vezes sem abrir o selo. */
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    providerCustomerId: varchar('provider_customer_id', { length: 200 }),
    brand: varchar('brand', { length: 20 }).notNull(),
    last4: varchar('last4', { length: 4 }).notNull(),
    expiryMonth: integer('expiry_month').notNull(),
    expiryYear: integer('expiry_year').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_saved_cards_owner').on(table.tenantKey, table.ownerRef),
    index('idx_saved_cards_token_hash').on(table.tenantKey, table.provider, table.tokenHash),
    uniqueIndex('idx_saved_cards_one_default')
      .on(table.tenantKey, table.ownerRef)
      .where(sql`${table.isDefault} AND ${table.removedAt} IS NULL`),
    check('saved_cards_last4_digits', sql`${table.last4} ~ '^[0-9]{0,4}$'`),
  ],
)

export type SavedCardRow = typeof savedCards.$inferSelect
