/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Só query builder, como o `DrizzlePaymentStore`: o formato do resultado cru de `db.execute` muda de
 * driver para driver. O advisory lock sai de um `select` sem `from`.
 */

import { and, asc, eq, inArray, lt, or, sql } from 'drizzle-orm'

import { CHARGE_STATUS } from '@adatechnology/payment-contracts'
import type { ChargeKind, ChargeStatus, PaymentMethod } from '@adatechnology/payment-contracts'

import type { PaymentDatabase } from '../database.types'
import { chargeRefunds, charges, paymentWebhookEvents } from '../schema/schema'
import type { ChargeRefundRow, ChargeRow, PaymentWebhookEventRow } from '../schema/schema'
import { REFUND_RECORD_STATUS, REFUND_STATUS_HOLDING_AMOUNT, WEBHOOK_EVENT_STATUS } from './charge.constant'
import type { ManualChargeMethod, RefundRecordStatus, WebhookEventStatus } from './charge.constant'
import type { StoredCharge, StoredRefund, StoredWebhookEvent } from './charge.types'
import type { ChargeStore } from './ChargeStore'
import { canAdvanceChargeStatus } from './chargeStatus'
import { createKeyedLimiter } from './keyedLimiter'

export function toStoredCharge(row: ChargeRow): StoredCharge {
  return {
    id: row.id,
    tenantKey: row.tenantKey,
    reference: row.reference,
    purpose: row.purpose,
    kind: row.kind as StoredCharge['kind'] & ChargeKind,
    manualMethod: row.manualMethod as ManualChargeMethod | null,
    amountCents: row.amountCents,
    currency: row.currency,
    refundedCents: row.refundedCents,
    status: row.status as ChargeStatus,
    statusReason: row.statusReason,
    provider: row.provider,
    providerChargeId: row.providerChargeId,
    providerPaymentId: row.providerPaymentId,
    paymentMethod: row.paymentMethod as PaymentMethod | null,
    dueAt: row.dueAt,
    idempotencyKey: row.idempotencyKey,
    payer: { name: row.payerName, email: row.payerEmail },
    pix: row.pixCopyPaste
      ? { copyPaste: row.pixCopyPaste, qrCodeBase64: row.pixQrCodeBase64, ticketUrl: row.pixTicketUrl }
      : null,
    paymentUrl: row.paymentUrl,
    boleto:
      row.boletoUrl || row.boletoIdentificationField || row.boletoBarCode
        ? { url: row.boletoUrl, identificationField: row.boletoIdentificationField, barCode: row.boletoBarCode }
        : null,
    recordedBy: row.recordedBy,
    receiptObjectKey: row.receiptObjectKey,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toStoredRefund(row: ChargeRefundRow): StoredRefund {
  return { ...row, status: row.status as RefundRecordStatus }
}

function toStoredWebhookEvent(row: PaymentWebhookEventRow): StoredWebhookEvent {
  return {
    ...row,
    paymentMethod: row.paymentMethod as PaymentMethod | null,
    status: row.status as WebhookEventStatus,
  }
}

const DEFAULT_MAX_CONCURRENT_LOCKS = 4

export type DrizzleChargeStoreOptions = {
  /**
   * Quantas trancas por chave o processo segura ao mesmo tempo. Cada uma ocupa uma conexão do pool e o
   * trabalho dentro dela usa outra: o pool precisa ter pelo menos `2 × maxConcurrentLocks` conexões.
   */
  readonly maxConcurrentLocks?: number
}

export class DrizzleChargeStore implements ChargeStore {
  private readonly limiter: ReturnType<typeof createKeyedLimiter>

  constructor(
    private readonly db: PaymentDatabase,
    options: DrizzleChargeStoreOptions = {},
  ) {
    this.limiter = createKeyedLimiter(options.maxConcurrentLocks ?? DEFAULT_MAX_CONCURRENT_LOCKS)
  }

  /**
   * Fila no processo (sem conexão) e, por baixo, advisory lock transacional para valer entre
   * processos. A transação só segura o lock; o trabalho usa outras conexões e já commita lá, então
   * quem espera o lock enxerga tudo ao entrar.
   */
  async serialize<T>(key: string, work: () => Promise<T>): Promise<T> {
    return this.limiter(key, () =>
      this.db.transaction(async (transaction) => {
        await transaction.select({ locked: sql`pg_advisory_xact_lock(hashtextextended(${key}, 0))` })
        return work()
      }),
    )
  }

  async findChargeById(id: string) {
    const [row] = await this.db.select().from(charges).where(eq(charges.id, id)).limit(1)
    return row ? toStoredCharge(row) : undefined
  }

  async findChargeByKey(idempotencyKey: string) {
    const [row] = await this.db.select().from(charges).where(eq(charges.idempotencyKey, idempotencyKey)).limit(1)
    return row ? toStoredCharge(row) : undefined
  }

  async listChargesByReference({ tenantKey, reference }: { tenantKey: string; reference: string }) {
    const rows = await this.db
      .select()
      .from(charges)
      .where(and(eq(charges.tenantKey, tenantKey), eq(charges.reference, reference)))
      .orderBy(asc(charges.createdAt))
    return rows.map(toStoredCharge)
  }

  async insertCharge(charge: Parameters<ChargeStore['insertCharge']>[0]) {
    const [row] = await this.db
      .insert(charges)
      .values({
        tenantKey: charge.tenantKey,
        reference: charge.reference,
        purpose: charge.purpose,
        kind: charge.kind,
        manualMethod: charge.manualMethod,
        amountCents: charge.amountCents,
        currency: charge.currency,
        status: charge.status,
        statusReason: charge.statusReason,
        provider: charge.provider,
        providerChargeId: charge.providerChargeId,
        providerPaymentId: charge.providerPaymentId,
        paymentMethod: charge.paymentMethod,
        dueAt: charge.dueAt,
        idempotencyKey: charge.idempotencyKey,
        payerName: charge.payer.name,
        payerEmail: charge.payer.email,
        pixCopyPaste: charge.pix?.copyPaste ?? null,
        pixQrCodeBase64: charge.pix?.qrCodeBase64 ?? null,
        pixTicketUrl: charge.pix?.ticketUrl ?? null,
        paymentUrl: charge.paymentUrl,
        boletoUrl: charge.boleto?.url ?? null,
        boletoIdentificationField: charge.boleto?.identificationField ?? null,
        boletoBarCode: charge.boleto?.barCode ?? null,
        recordedBy: charge.recordedBy,
        receiptObjectKey: charge.receiptObjectKey,
      })
      .onConflictDoNothing({ target: charges.idempotencyKey })
      .returning()
    if (row) return { row: toStoredCharge(row), created: true }
    const existing = await this.findChargeByKey(charge.idempotencyKey)
    if (!existing) throw new Error('payment-module: cobrança não gravada nem encontrada')
    return { row: existing, created: false }
  }

  async transitionCharge(params: Parameters<ChargeStore['transitionCharge']>[0]) {
    return this.db.transaction(async (transaction) => {
      const [current] = await transaction.select().from(charges).where(eq(charges.id, params.id)).for('update').limit(1)
      if (!current) throw new Error(`payment-module: cobrança ${params.id} não existe`)
      const previousStatus = current.status as ChargeStatus
      const changed = canAdvanceChargeStatus(previousStatus, params.to)
      const [saved] = await transaction
        .update(charges)
        .set({
          ...(changed ? { status: params.to, statusReason: params.reason ?? null } : {}),
          providerPaymentId: current.providerPaymentId ?? params.providerPaymentId ?? null,
          paymentMethod: current.paymentMethod ?? params.paymentMethod ?? null,
          ...(changed && params.to === CHARGE_STATUS.REFUNDED && current.refundedCents < current.amountCents
            ? { refundedCents: current.amountCents }
            : {}),
          updatedAt: params.at,
        })
        .where(eq(charges.id, params.id))
        .returning()
      if (params.webhookEventId) {
        await transaction
          .update(paymentWebhookEvents)
          .set({
            status: changed ? WEBHOOK_EVENT_STATUS.APPLIED : WEBHOOK_EVENT_STATUS.IGNORED,
            chargeId: params.id,
            processedAt: params.at,
            lastError: null,
            attempts: sql`${paymentWebhookEvents.attempts} + 1`,
            ...(changed ? {} : { hookedAt: params.at }),
          })
          .where(eq(paymentWebhookEvents.id, params.webhookEventId))
      }
      return { charge: toStoredCharge(saved!), previousStatus, changed }
    })
  }

  async findChargeForEvent(params: Parameters<ChargeStore['findChargeForEvent']>[0]) {
    const ids = [params.providerObjectId, params.transactionId].filter((id): id is string => id !== null)
    if (ids.length > 0) {
      const [byProviderId] = await this.db
        .select()
        .from(charges)
        .where(
          and(
            eq(charges.provider, params.provider),
            or(inArray(charges.providerChargeId, ids), inArray(charges.providerPaymentId, ids)),
          ),
        )
        .limit(1)
      if (byProviderId) return toStoredCharge(byProviderId)
    }
    if (params.reference === null) return undefined
    const open = await this.db
      .select()
      .from(charges)
      .where(
        and(
          eq(charges.tenantKey, params.tenantKey),
          eq(charges.provider, params.provider),
          eq(charges.reference, params.reference),
          inArray(charges.status, [CHARGE_STATUS.PENDING, CHARGE_STATUS.AUTHORIZED]),
        ),
      )
      .limit(2)
    return open.length === 1 ? toStoredCharge(open[0]!) : undefined
  }

  async insertRefund(refund: Parameters<ChargeStore['insertRefund']>[0]) {
    const [row] = await this.db
      .insert(chargeRefunds)
      .values({ ...refund, status: REFUND_RECORD_STATUS.PROPOSED })
      .onConflictDoNothing({ target: chargeRefunds.idempotencyKey })
      .returning()
    if (row) return { row: toStoredRefund(row), created: true }
    const [existing] = await this.db
      .select()
      .from(chargeRefunds)
      .where(eq(chargeRefunds.idempotencyKey, refund.idempotencyKey))
      .limit(1)
    if (!existing) throw new Error('payment-module: estorno não gravado nem encontrado')
    return { row: toStoredRefund(existing), created: false }
  }

  async findRefundById(id: string) {
    const [row] = await this.db.select().from(chargeRefunds).where(eq(chargeRefunds.id, id)).limit(1)
    return row ? toStoredRefund(row) : undefined
  }

  async listRefunds(chargeId: string) {
    const rows = await this.db
      .select()
      .from(chargeRefunds)
      .where(eq(chargeRefunds.chargeId, chargeId))
      .orderBy(asc(chargeRefunds.createdAt))
    return rows.map(toStoredRefund)
  }

  async sumHeldRefundCents(chargeId: string) {
    const [row] = await this.db
      .select({ total: sql<number>`coalesce(sum(${chargeRefunds.amountCents}), 0)::int` })
      .from(chargeRefunds)
      .where(
        and(eq(chargeRefunds.chargeId, chargeId), inArray(chargeRefunds.status, [...REFUND_STATUS_HOLDING_AMOUNT])),
      )
    return row?.total ?? 0
  }

  async transitionRefund(params: Parameters<ChargeStore['transitionRefund']>[0]) {
    const [row] = await this.db
      .update(chargeRefunds)
      .set({
        status: params.to,
        ...(params.approvedBy !== undefined ? { approvedBy: params.approvedBy } : {}),
        ...(params.providerRefundId !== undefined ? { providerRefundId: params.providerRefundId } : {}),
        ...(params.lastError !== undefined ? { lastError: params.lastError } : {}),
        updatedAt: params.at,
      })
      .where(and(eq(chargeRefunds.id, params.id), inArray(chargeRefunds.status, [...params.from])))
      .returning()
    return row ? toStoredRefund(row) : undefined
  }

  async completeRefund(params: Parameters<ChargeStore['completeRefund']>[0]) {
    return this.db.transaction(async (transaction) => {
      const [refund] = await transaction
        .select()
        .from(chargeRefunds)
        .where(eq(chargeRefunds.id, params.id))
        .for('update')
        .limit(1)
      const completable: string[] = [REFUND_RECORD_STATUS.APPROVED, REFUND_RECORD_STATUS.OUTCOME_UNKNOWN]
      if (!refund || !completable.includes(refund.status)) return undefined
      const [charge] = await transaction
        .select()
        .from(charges)
        .where(eq(charges.id, refund.chargeId))
        .for('update')
        .limit(1)
      if (!charge) throw new Error('payment-module: cobrança do estorno não existe')
      const previousChargeStatus = charge.status as ChargeStatus
      const refundedCents = charge.refundedCents + refund.amountCents
      const chargeRefunded =
        refundedCents >= charge.amountCents && canAdvanceChargeStatus(previousChargeStatus, CHARGE_STATUS.REFUNDED)
      const [savedCharge] = await transaction
        .update(charges)
        .set({ refundedCents, ...(chargeRefunded ? { status: CHARGE_STATUS.REFUNDED } : {}), updatedAt: params.at })
        .where(eq(charges.id, charge.id))
        .returning()
      const [savedRefund] = await transaction
        .update(chargeRefunds)
        .set({
          status: REFUND_RECORD_STATUS.SENT,
          providerRefundId: params.providerRefundId,
          lastError: null,
          updatedAt: params.at,
        })
        .where(eq(chargeRefunds.id, refund.id))
        .returning()
      return {
        refund: toStoredRefund(savedRefund!),
        charge: toStoredCharge(savedCharge!),
        chargeRefunded,
        previousChargeStatus,
      }
    })
  }

  async insertWebhookEvent(event: Parameters<ChargeStore['insertWebhookEvent']>[0]) {
    const [row] = await this.db
      .insert(paymentWebhookEvents)
      .values({ ...event, status: WEBHOOK_EVENT_STATUS.RECEIVED })
      .onConflictDoNothing({ target: [paymentWebhookEvents.provider, paymentWebhookEvents.eventId] })
      .returning()
    if (row) return { row: toStoredWebhookEvent(row), created: true }
    const [existing] = await this.db
      .select()
      .from(paymentWebhookEvents)
      .where(and(eq(paymentWebhookEvents.provider, event.provider), eq(paymentWebhookEvents.eventId, event.eventId)))
      .limit(1)
    if (!existing) throw new Error('payment-module: aviso não gravado nem encontrado')
    return { row: toStoredWebhookEvent(existing), created: false }
  }

  async findWebhookEvent(id: string) {
    const [row] = await this.db.select().from(paymentWebhookEvents).where(eq(paymentWebhookEvents.id, id)).limit(1)
    return row ? toStoredWebhookEvent(row) : undefined
  }

  async listWebhookEvents(params: Parameters<ChargeStore['listWebhookEvents']>[0]) {
    const rows = await this.db
      .select()
      .from(paymentWebhookEvents)
      .where(
        and(
          inArray(paymentWebhookEvents.status, [...params.statuses]),
          params.receivedBefore ? lt(paymentWebhookEvents.receivedAt, params.receivedBefore) : undefined,
          params.tenantKey ? eq(paymentWebhookEvents.tenantKey, params.tenantKey) : undefined,
        ),
      )
      .orderBy(asc(paymentWebhookEvents.receivedAt))
      .limit(params.limit)
    return rows.map(toStoredWebhookEvent)
  }

  async markWebhookEvent(params: Parameters<ChargeStore['markWebhookEvent']>[0]) {
    await this.db
      .update(paymentWebhookEvents)
      .set({
        status: params.status,
        ...(params.chargeId ? { chargeId: params.chargeId } : {}),
        lastError: params.lastError ?? null,
        attempts: sql`${paymentWebhookEvents.attempts} + 1`,
        processedAt: params.at,
      })
      .where(eq(paymentWebhookEvents.id, params.id))
  }

  async markWebhookEventHooked({ id, at }: { id: string; at: Date }) {
    await this.db.update(paymentWebhookEvents).set({ hookedAt: at }).where(eq(paymentWebhookEvents.id, id))
  }
}
