/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Webhook de cobrança em duas etapas, para responder 200 rápido sem perder nada:
 *  1. `ingestWebhook`: autentica pelo provedor, grava o aviso (uma vez, pelo id dele) e põe um job na fila;
 *  2. `processWebhookEvent` (o handler do job): casa com a cobrança, avança o status e chama o gancho do host.
 * Sem fila injetada, a etapa 2 roda na hora, dentro da mesma requisição.
 */

import { createHash } from 'node:crypto'

import { PermanentJobError } from '@adatechnology/job-queue-contracts'
import { PaymentProviderNotConfiguredError } from '@adatechnology/payment-contracts'
import type { IncomingWebhook } from '@adatechnology/payment-contracts'

import {
  CHARGE_JOB_KIND,
  CHARGE_JOB_REFERENCE_TYPE,
  DEFAULT_WEBHOOK_RECOVERY_AGE_MS,
  MAX_ERROR_LENGTH,
  WEBHOOK_EVENT_STATUS,
} from './charge.constant'
import type { WebhookEventStatus } from './charge.constant'
import { WebhookEventNotFoundError } from './charge.errors'
import type { ChargeDeps, ChargeJobHandlers, StoredWebhookEvent } from './charge.types'
import { fireChargeHook } from './chargeHooks'
import { chargeStatusForEvent } from './chargeStatus'
import { truncateError } from './chargeValidation'

export type IngestWebhookInput = { readonly tenantKey?: string; readonly provider: string } & IncomingWebhook

export type IngestWebhookResult = {
  readonly duplicate: boolean
  readonly eventId: string
  readonly status: WebhookEventStatus
}

export type ProcessWebhookOutcome = 'applied' | 'ignored' | 'unmatched'

export type RecoveryResult = {
  readonly attempted: number
  readonly failures: readonly { readonly eventId: string; readonly error: string }[]
}

const NEEDS_PROCESSING: readonly WebhookEventStatus[] = [
  WEBHOOK_EVENT_STATUS.RECEIVED,
  WEBHOOK_EVENT_STATUS.UNMATCHED,
  WEBHOOK_EVENT_STATUS.FAILED,
]

export function createWebhookOperations(
  deps: ChargeDeps,
  resolveProviderOrThrow: (
    tenantKey: string,
    name: string,
  ) => Promise<import('@adatechnology/payment-contracts').PaymentProviderPort>,
) {
  const { store } = deps

  async function enqueue(event: StoredWebhookEvent): Promise<void> {
    if (!deps.queue) return
    await deps.queue.schedule({
      kind: CHARGE_JOB_KIND.PROCESS_WEBHOOK_EVENT,
      runAt: deps.now(),
      reference: { type: CHARGE_JOB_REFERENCE_TYPE, id: event.id },
      ownerRef: event.tenantKey,
      payload: { eventId: event.id },
      idempotencyKey: `payment-webhook:${event.provider}:${event.eventId}`,
    })
  }

  async function runHook(event: StoredWebhookEvent) {
    const charge = event.chargeId ? await store.findChargeById(event.chargeId) : undefined
    const status = chargeStatusForEvent(event.type)
    if (!charge || !status) return
    await fireChargeHook(deps, { charge, eventId: event.eventId, previousStatus: undefined }, status)
    await store.markWebhookEventHooked({ id: event.id, at: deps.now() })
  }

  async function apply(event: StoredWebhookEvent): Promise<ProcessWebhookOutcome> {
    if (event.status === WEBHOOK_EVENT_STATUS.IGNORED) return 'ignored'
    if (event.status === WEBHOOK_EVENT_STATUS.APPLIED) {
      // A mudança já foi gravada; só faltou o gancho (o host caiu, ou lançou erro).
      if (!event.hookedAt) await runHook(event)
      return 'applied'
    }
    const to = chargeStatusForEvent(event.type)
    if (!to) {
      await store.markWebhookEvent({ id: event.id, status: WEBHOOK_EVENT_STATUS.IGNORED, at: deps.now() })
      return 'ignored'
    }
    const charge = await store.findChargeForEvent({
      tenantKey: event.tenantKey,
      provider: event.provider,
      providerObjectId: event.providerObjectId,
      transactionId: event.transactionId,
      reference: event.reference,
    })
    if (!charge) {
      // O aviso pode chegar antes de a cobrança ser gravada aqui: fica `unmatched` e tenta de novo.
      await store.markWebhookEvent({ id: event.id, status: WEBHOOK_EVENT_STATUS.UNMATCHED, at: deps.now() })
      return 'unmatched'
    }
    const result = await store.transitionCharge({
      id: charge.id,
      to,
      reason: event.providerEventType.slice(0, 60),
      providerPaymentId: event.transactionId ?? undefined,
      paymentMethod: event.paymentMethod ?? undefined,
      at: deps.now(),
      webhookEventId: event.id,
    })
    if (!result.changed) return 'ignored'
    await fireChargeHook(deps, {
      charge: result.charge,
      eventId: event.eventId,
      previousStatus: result.previousStatus,
    })
    await store.markWebhookEventHooked({ id: event.id, at: deps.now() })
    return 'applied'
  }

  async function processWebhookEvent(id: string): Promise<ProcessWebhookOutcome> {
    return store.serialize(`webhook-event:${id}`, async () => {
      const event = await store.findWebhookEvent(id)
      if (!event) throw new WebhookEventNotFoundError(id)
      try {
        return await apply(event)
      } catch (error) {
        // Se a mudança já foi gravada (e só o gancho falhou), o aviso continua `applied`.
        const latest = await store.findWebhookEvent(id)
        await store.markWebhookEvent({
          id,
          status:
            latest?.status === WEBHOOK_EVENT_STATUS.APPLIED
              ? WEBHOOK_EVENT_STATUS.APPLIED
              : WEBHOOK_EVENT_STATUS.FAILED,
          lastError: truncateError(error, MAX_ERROR_LENGTH),
          at: deps.now(),
        })
        throw error
      }
    })
  }

  async function dispatch(event: StoredWebhookEvent): Promise<void> {
    if (deps.queue) await enqueue(event)
    else await processWebhookEvent(event.id)
  }

  /** Cada chamada ocupa duas conexões do pool (lock + trabalho): em fila, de propósito. */
  async function runBatch(events: readonly StoredWebhookEvent[]): Promise<RecoveryResult> {
    const failures: { eventId: string; error: string }[] = []
    for (const event of events) {
      try {
        await dispatch(event)
      } catch (error) {
        failures.push({ eventId: event.id, error: truncateError(error, MAX_ERROR_LENGTH) })
      }
    }
    return { attempted: events.length, failures }
  }

  const jobHandlers: ChargeJobHandlers = {
    [CHARGE_JOB_KIND.PROCESS_WEBHOOK_EVENT]: async ({ job }) => {
      const eventId = job.payload['eventId']
      if (typeof eventId !== 'string') throw new PermanentJobError('job sem eventId')
      try {
        const outcome = await processWebhookEvent(eventId)
        if (outcome === 'unmatched') throw new Error('nenhuma cobrança casa com o aviso (ainda)')
      } catch (error) {
        if (error instanceof WebhookEventNotFoundError) throw new PermanentJobError(error.message, { cause: error })
        throw error
      }
    },
  }

  return {
    jobHandlers,
    processWebhookEvent,

    /** Responde rápido: autentica, grava e enfileira. O mesmo aviso de novo só reenfileira se ainda não foi tratado. */
    async ingestWebhook(input: IngestWebhookInput): Promise<IngestWebhookResult> {
      const tenantKey = input.tenantKey ?? deps.defaultTenantKey
      const provider = await resolveProviderOrThrow(tenantKey, input.provider)
      if (!provider.isConfigured()) throw new PaymentProviderNotConfiguredError(provider.name)
      const parsed = await provider.parseWebhook({ headers: input.headers, rawBody: input.rawBody })
      const { row, created } = await store.insertWebhookEvent({
        tenantKey,
        provider: parsed.provider,
        eventId: parsed.eventId,
        payloadHash: createHash('sha256').update(input.rawBody).digest('hex'),
        type: parsed.type,
        providerEventType: parsed.providerEventType.slice(0, 120),
        occurredAt: parsed.occurredAt,
        providerObjectId: parsed.subscriptionId,
        transactionId: parsed.transactionId,
        reference: parsed.customerRef,
        paymentMethod: parsed.paymentMethod,
        amountCents: parsed.amount?.cents ?? null,
        currency: parsed.amount?.currency ?? null,
      })
      if (
        created ||
        NEEDS_PROCESSING.includes(row.status) ||
        (row.status === WEBHOOK_EVENT_STATUS.APPLIED && !row.hookedAt)
      ) {
        await dispatch(row)
      }
      deps.logger?.info('payment: webhook de cobrança recebido', {
        provider: parsed.provider,
        type: parsed.providerEventType,
        duplicate: !created,
      })
      const latest = deps.queue ? row : ((await store.findWebhookEvent(row.id)) ?? row)
      return { duplicate: !created, eventId: row.id, status: latest.status }
    },

    /** Reprocessa um aviso (tela de status): `failed`, `unmatched` ou `applied` sem gancho. */
    async reprocessWebhookEvent(params: { readonly eventId: string }): Promise<ProcessWebhookOutcome> {
      return processWebhookEvent(params.eventId)
    },

    /** Reprocessa em lote os avisos que falharam ou não casaram. Resumo do que falhou e por quê. */
    async reprocessFailedWebhookEvents(params: { readonly tenantKey?: string; readonly limit?: number } = {}) {
      const events = await store.listWebhookEvents({
        statuses: [WEBHOOK_EVENT_STATUS.FAILED, WEBHOOK_EVENT_STATUS.UNMATCHED],
        tenantKey: params.tenantKey,
        limit: params.limit ?? 50,
      })
      return runBatch(events)
    },

    /** Rotina de recuperação: aviso gravado e nunca tratado (o processo caiu antes de enfileirar). */
    async recoverPendingWebhookEvents(params: { readonly olderThanMs?: number; readonly limit?: number } = {}) {
      const events = await store.listWebhookEvents({
        statuses: [WEBHOOK_EVENT_STATUS.RECEIVED],
        receivedBefore: new Date(deps.now().getTime() - (params.olderThanMs ?? DEFAULT_WEBHOOK_RECOVERY_AGE_MS)),
        limit: params.limit ?? 50,
      })
      return runBatch(events)
    },

    async listWebhookEvents(params: {
      readonly statuses: readonly WebhookEventStatus[]
      readonly tenantKey?: string
      readonly limit?: number
    }) {
      return store.listWebhookEvents({ ...params, limit: params.limit ?? 50 })
    },
  }
}
