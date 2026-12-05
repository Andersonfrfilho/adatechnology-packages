/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Para o host testar cobranças sem Postgres e sem provedor de verdade. O store em memória segue as
 * regras do `DrizzleChargeStore` (o teste de integração do pacote roda os dois contra os mesmos cenários).
 */

import { randomUUID } from 'node:crypto'

import {
  CHARGE_KIND,
  CHARGE_STATUS,
  PaymentOutcomeUnknownError,
  PaymentProviderUnavailableError,
  PAYMENT_ERROR_CODE,
  PaymentError,
  REFUND_STATUS,
} from '@adatechnology/payment-contracts'
import type {
  Charge,
  ChargeCapablePaymentProvider,
  ChargeKind,
  ChargeRefund,
  CreateChargeParams,
} from '@adatechnology/payment-contracts'

import { REFUND_RECORD_STATUS, REFUND_STATUS_HOLDING_AMOUNT, WEBHOOK_EVENT_STATUS } from '../charges/charge.constant'
import type { StoredCharge, StoredRefund, StoredWebhookEvent } from '../charges/charge.types'
import type { ChargeStore, CompleteRefundResult } from '../charges/ChargeStore'
import { canAdvanceChargeStatus } from '../charges/chargeStatus'
import { createFakePaymentProvider } from './index'

export function createInMemoryChargeStore(): ChargeStore & {
  readonly charges: Map<string, StoredCharge>
  readonly refunds: Map<string, StoredRefund>
  readonly webhookEvents: Map<string, StoredWebhookEvent>
} {
  const charges = new Map<string, StoredCharge>()
  const refunds = new Map<string, StoredRefund>()
  const webhookEvents = new Map<string, StoredWebhookEvent>()
  const tails = new Map<string, Promise<unknown>>()
  const all = <T>(map: Map<string, T>) => [...map.values()]

  return {
    charges,
    refunds,
    webhookEvents,

    async serialize(key, work) {
      const previous = tails.get(key) ?? Promise.resolve()
      const run = previous.then(work, work)
      tails.set(
        key,
        run.catch(() => undefined),
      )
      return run
    },

    async findChargeById(id) {
      return charges.get(id)
    },
    async findChargeByKey({ tenantKey, idempotencyKey }) {
      return all(charges).find((row) => row.tenantKey === tenantKey && row.idempotencyKey === idempotencyKey)
    },
    async listChargesByReference({ tenantKey, reference }) {
      return all(charges).filter((row) => row.tenantKey === tenantKey && row.reference === reference)
    },
    async insertCharge(charge) {
      const existing = all(charges).find(
        (row) => row.tenantKey === charge.tenantKey && row.idempotencyKey === charge.idempotencyKey,
      )
      if (existing) return { row: existing, created: false }
      const now = new Date()
      const row: StoredCharge = { ...charge, id: randomUUID(), refundedCents: 0, createdAt: now, updatedAt: now }
      charges.set(row.id, row)
      return { row, created: true }
    },
    async transitionCharge(params) {
      const current = charges.get(params.id)
      if (!current) throw new Error(`payment-module: cobrança ${params.id} não existe`)
      const changed = canAdvanceChargeStatus(current.status, params.to)
      const saved: StoredCharge = {
        ...current,
        ...(changed ? { status: params.to, statusReason: params.reason ?? null } : {}),
        ...(changed && params.to === CHARGE_STATUS.REFUNDED
          ? { refundedCents: Math.max(current.refundedCents, current.amountCents) }
          : {}),
        providerPaymentId: current.providerPaymentId ?? params.providerPaymentId ?? null,
        paymentMethod: current.paymentMethod ?? params.paymentMethod ?? null,
        updatedAt: params.at,
      }
      charges.set(saved.id, saved)
      const event = params.webhookEventId ? webhookEvents.get(params.webhookEventId) : undefined
      if (event) {
        webhookEvents.set(event.id, {
          ...event,
          status: changed ? WEBHOOK_EVENT_STATUS.APPLIED : WEBHOOK_EVENT_STATUS.IGNORED,
          chargeId: saved.id,
          processedAt: params.at,
          lastError: null,
          attempts: event.attempts + 1,
          hookedAt: changed ? event.hookedAt : params.at,
        })
      }
      return { charge: saved, previousStatus: current.status, changed }
    },
    async findChargeForEvent({ tenantKey, provider, providerObjectId, transactionId, reference }) {
      const ids = [providerObjectId, transactionId].filter((id): id is string => id !== null)
      const byId = all(charges).find(
        (row) =>
          row.tenantKey === tenantKey &&
          row.provider === provider &&
          ids.some((id) => row.providerChargeId === id || row.providerPaymentId === id),
      )
      if (byId || reference === null) return byId
      const open = all(charges).filter(
        (row) =>
          row.tenantKey === tenantKey &&
          row.provider === provider &&
          row.reference === reference &&
          (row.status === CHARGE_STATUS.PENDING || row.status === CHARGE_STATUS.AUTHORIZED),
      )
      return open.length === 1 ? open[0] : undefined
    },

    async insertRefund(refund) {
      const existing = all(refunds).find(
        (row) => row.tenantKey === refund.tenantKey && row.idempotencyKey === refund.idempotencyKey,
      )
      if (existing) return { row: existing, created: false }
      const now = new Date()
      const row: StoredRefund = {
        ...refund,
        id: randomUUID(),
        status: REFUND_RECORD_STATUS.PROPOSED,
        approvedBy: null,
        providerRefundId: null,
        lastError: null,
        lastErrorCode: null,
        createdAt: now,
        updatedAt: now,
      }
      refunds.set(row.id, row)
      return { row, created: true }
    },
    async findRefundById(id) {
      return refunds.get(id)
    },
    async findRefundByKey({ tenantKey, idempotencyKey }) {
      return all(refunds).find((row) => row.tenantKey === tenantKey && row.idempotencyKey === idempotencyKey)
    },
    async listRefunds(chargeId) {
      return all(refunds).filter((row) => row.chargeId === chargeId)
    },
    async sumHeldRefundCents(chargeId) {
      return all(refunds)
        .filter((row) => row.chargeId === chargeId && REFUND_STATUS_HOLDING_AMOUNT.includes(row.status))
        .reduce((sum, row) => sum + row.amountCents, 0)
    },
    async transitionRefund(params) {
      const current = refunds.get(params.id)
      if (!current || !params.from.includes(current.status)) return undefined
      const saved: StoredRefund = {
        ...current,
        status: params.to,
        ...(params.approvedBy !== undefined ? { approvedBy: params.approvedBy } : {}),
        ...(params.providerRefundId !== undefined ? { providerRefundId: params.providerRefundId } : {}),
        ...(params.lastError !== undefined ? { lastError: params.lastError } : {}),
        ...(params.lastErrorCode !== undefined ? { lastErrorCode: params.lastErrorCode } : {}),
        updatedAt: params.at,
      }
      refunds.set(saved.id, saved)
      return saved
    },
    async completeRefund(params): Promise<CompleteRefundResult | undefined> {
      const refund = refunds.get(params.id)
      const completable: string[] = [REFUND_RECORD_STATUS.APPROVED, REFUND_RECORD_STATUS.OUTCOME_UNKNOWN]
      if (!refund || !completable.includes(refund.status)) return undefined
      const charge = charges.get(refund.chargeId)!
      const alreadyCounted = charge.status === CHARGE_STATUS.REFUNDED
      const refundedCents = alreadyCounted ? charge.refundedCents : charge.refundedCents + refund.amountCents
      if (refundedCents > charge.amountCents) throw new Error('payment-module: estorno passaria do valor da cobrança')
      const chargeRefunded =
        refundedCents >= charge.amountCents && canAdvanceChargeStatus(charge.status, CHARGE_STATUS.REFUNDED)
      const savedCharge: StoredCharge = {
        ...charge,
        refundedCents,
        ...(chargeRefunded ? { status: CHARGE_STATUS.REFUNDED } : {}),
        updatedAt: params.at,
      }
      const savedRefund: StoredRefund = {
        ...refund,
        status: REFUND_RECORD_STATUS.SENT,
        providerRefundId: params.providerRefundId,
        lastError: null,
        lastErrorCode: null,
        updatedAt: params.at,
      }
      charges.set(savedCharge.id, savedCharge)
      refunds.set(savedRefund.id, savedRefund)
      return { refund: savedRefund, charge: savedCharge, chargeRefunded, previousChargeStatus: charge.status }
    },

    async insertWebhookEvent(event) {
      const existing = all(webhookEvents).find(
        (row) => row.provider === event.provider && row.eventId === event.eventId,
      )
      if (existing) return { row: existing, created: false }
      const row: StoredWebhookEvent = {
        ...event,
        id: randomUUID(),
        status: WEBHOOK_EVENT_STATUS.RECEIVED,
        chargeId: null,
        attempts: 0,
        lastError: null,
        receivedAt: new Date(),
        processedAt: null,
        hookedAt: null,
      }
      webhookEvents.set(row.id, row)
      return { row, created: true }
    },
    async findWebhookEvent(id) {
      return webhookEvents.get(id)
    },
    async listWebhookEvents(params) {
      return all(webhookEvents)
        .filter(
          (row) =>
            params.statuses.includes(row.status) ||
            (params.includeHookPending === true &&
              row.status === WEBHOOK_EVENT_STATUS.APPLIED &&
              row.hookedAt === null),
        )
        .filter((row) => !params.receivedBefore || row.receivedAt < params.receivedBefore)
        .filter((row) => !params.tenantKey || row.tenantKey === params.tenantKey)
        .slice(0, params.limit)
    },
    async markWebhookEvent(params) {
      const event = webhookEvents.get(params.id)
      if (!event) return
      webhookEvents.set(event.id, {
        ...event,
        status: params.status,
        chargeId: params.chargeId ?? event.chargeId,
        lastError: params.lastError ?? null,
        attempts: event.attempts + 1,
        processedAt: params.at,
      })
    },
    async markWebhookEventHooked({ id, at }) {
      const event = webhookEvents.get(id)
      if (event) webhookEvents.set(id, { ...event, hookedAt: at })
    },
  }
}

export type FakeRefundBehavior = 'approved' | 'pending' | 'failed' | 'unknown' | 'unavailable' | 'refused'

export type FakeChargeProvider = ChargeCapablePaymentProvider & {
  /** O que o `refundCharge` faz na próxima chamada. */
  refundBehavior: FakeRefundBehavior
  readonly calls: {
    readonly createCharge: CreateChargeParams[]
    readonly cancelCharge: string[]
    readonly refundCharge: {
      readonly paymentId: string
      readonly idempotencyKey: string
      readonly cents: number | undefined
    }[]
    readonly captureCharge: string[]
    readonly resumeCharge: string[]
  }
}

/**
 * Provedor de cobrança de mentira. O `createCharge` imita o "procurar e depois criar" do Asaas: confere a
 * chave, espera um instante e só então grava — sem a trava do módulo, duas chamadas juntas criam duas cobranças.
 */
export function createFakeChargeProvider(params: {
  readonly secret: string | undefined
  readonly name?: string
  readonly chargeKinds?: readonly ChargeKind[]
  readonly withPreAuthorization?: boolean
}): FakeChargeProvider {
  const base = createFakePaymentProvider({ secret: params.secret, ...(params.name ? { name: params.name } : {}) })
  const created = new Map<string, Charge>()
  let sequence = 0
  const calls: FakeChargeProvider['calls'] = {
    createCharge: [],
    cancelCharge: [],
    refundCharge: [],
    captureCharge: [],
    resumeCharge: [],
  }

  function build(
    input: { kind: ChargeKind; amount: Charge['amount']; reference: string; expiresAt?: Date | undefined },
    status: Charge['status'],
  ): Charge {
    sequence += 1
    const id = `fake_${sequence}`
    return {
      provider: base.name,
      id,
      kind: input.kind,
      status,
      amount: input.amount,
      reference: input.reference,
      expiresAt: input.expiresAt ?? null,
      paymentMethod: null,
      ...(input.kind === CHARGE_KIND.PIX
        ? { pix: { copyPaste: `000201fake${id}`, qrCodeBase64: null, ticketUrl: null } }
        : input.kind === CHARGE_KIND.EMBEDDED
          ? { embedded: { clientSecret: `${id}_secret_${sequence}` } }
          : { paymentUrl: `https://pay.example/${id}` }),
    }
  }

  const provider: FakeChargeProvider = {
    ...base,
    refundBehavior: 'approved',
    calls,
    chargeKinds: params.chargeKinds ?? [CHARGE_KIND.PIX, CHARGE_KIND.PAYMENT_LINK, CHARGE_KIND.EMBEDDED],

    async createCharge(input) {
      calls.createCharge.push(input)
      const known = created.get(input.idempotencyKey)
      if (known) return known
      await new Promise((resolve) => setTimeout(resolve, 15))
      const charge = build(input, CHARGE_STATUS.PENDING)
      created.set(input.idempotencyKey, charge)
      return charge
    },
    async cancelCharge({ id }) {
      calls.cancelCharge.push(id)
    },
    async resumeCharge({ id }) {
      calls.resumeCharge.push(id)
      const known = [...created.values()].find((charge) => charge.id === id)
      if (!known) throw new PaymentError('cobrança desconhecida', PAYMENT_ERROR_CODE.CONFIG_INVALID)
      return known
    },
    async refundCharge({ paymentId, amount, idempotencyKey }): Promise<ChargeRefund> {
      calls.refundCharge.push({ paymentId, idempotencyKey, cents: amount?.cents })
      if (provider.refundBehavior === 'unknown') throw new PaymentOutcomeUnknownError(base.name, 'sem resposta')
      if (provider.refundBehavior === 'unavailable') throw new PaymentProviderUnavailableError(base.name, 'fora do ar')
      if (provider.refundBehavior === 'refused') {
        throw new PaymentError('recusado', PAYMENT_ERROR_CODE.CONFIG_INVALID)
      }
      const status =
        provider.refundBehavior === 'failed'
          ? REFUND_STATUS.FAILED
          : provider.refundBehavior === 'pending'
            ? REFUND_STATUS.PENDING
            : REFUND_STATUS.APPROVED
      return {
        provider: base.name,
        id: `refund_${idempotencyKey}`,
        paymentId,
        amount: amount ?? { cents: 0, currency: 'BRL' },
        status,
        createdAt: new Date(),
      }
    },
    ...(params.withPreAuthorization
      ? {
          async preAuthorize(input: Parameters<NonNullable<ChargeCapablePaymentProvider['preAuthorize']>>[0]) {
            return {
              ...build(
                { kind: CHARGE_KIND.PAYMENT_LINK, amount: input.amount, reference: input.reference },
                CHARGE_STATUS.AUTHORIZED,
              ),
              paymentMethod: 'credit_card' as const,
            }
          },
          async captureCharge(input: Parameters<NonNullable<ChargeCapablePaymentProvider['captureCharge']>>[0]) {
            calls.captureCharge.push(input.id)
            return {
              ...build(
                {
                  kind: CHARGE_KIND.PAYMENT_LINK,
                  amount: input.amount ?? { cents: 0, currency: 'BRL' },
                  reference: '',
                },
                CHARGE_STATUS.APPROVED,
              ),
              id: input.id,
            }
          },
        }
      : {}),
  }
  return provider
}
