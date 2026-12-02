/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Os mesmos cenários rodam contra o store em memória e contra o Postgres: o que o módulo promete
 * (idempotência, status que só avança, estorno em duas mãos) não depende de qual store está por baixo.
 */

import { expect, it } from 'bun:test'

import {
  CHARGE_KIND,
  CHARGE_STATUS,
  PAYMENT_ERROR_CODE,
  PAYMENT_EVENT_TYPE,
  PaymentProviderCapabilityMissingError,
  PaymentProviderNotConfiguredError,
  PaymentWebhookUnauthorizedError,
} from '@adatechnology/payment-contracts'
import type { PaymentEventType } from '@adatechnology/payment-contracts'
import type { JobExecution, JobRecord } from '@adatechnology/job-queue-contracts'

import { createChargeModule } from './ChargeModule'
import { REFUND_RECORD_STATUS, WEBHOOK_EVENT_STATUS } from './charge.constant'
import type { ChargeStore } from './ChargeStore'
import {
  ChargeInvalidStateError,
  ChargeValidationError,
  RefundInvalidError,
  RefundSameActorError,
} from './charge.errors'
import { createFakeChargeProvider, type FakeChargeProvider } from '../testing/chargeTesting'
import { FAKE_PAYMENT_SECRET_HEADER } from '../testing'

const SECRET = 'segredo-de-teste'
const TENANT = 'empresa-1'
const IN_ONE_DAY = () => new Date(Date.now() + 24 * 60 * 60 * 1000)

export type ScenarioContext = {
  readonly store: ChargeStore
  readonly provider: FakeChargeProvider
  readonly hookLog: string[]
  readonly scheduledJobs: { readonly kind: string; readonly eventId: string; readonly idempotencyKey: string }[]
  readonly module: ReturnType<typeof createChargeModule>
  setHookFailure(hook: 'approved' | undefined): void
}

export function buildScenarioContext(params: {
  readonly store: ChargeStore
  readonly useQueue?: boolean
  readonly withPreAuthorization?: boolean
  readonly noProvider?: boolean
}): ScenarioContext {
  const provider = createFakeChargeProvider({
    secret: SECRET,
    withPreAuthorization: params.withPreAuthorization ?? true,
  })
  const hookLog: string[] = []
  const scheduledJobs: ScenarioContext['scheduledJobs'] = []
  let failing: 'approved' | undefined
  const log = (name: string) => (hook: { charge: { id: string; status: string }; eventId: string }) => {
    if (failing === 'approved' && name === 'approved') throw new Error('host fora do ar')
    hookLog.push(
      `${name}:${hook.charge.status}:${hook.eventId.startsWith('local:') ? hook.eventId.split(':')[1] : hook.eventId}`,
    )
  }
  const module = createChargeModule({
    store: params.store,
    resolveProvider: async ({ tenantKey }) => (params.noProvider || tenantKey !== TENANT ? undefined : provider),
    defaultTenantKey: TENANT,
    ...(params.useQueue
      ? {
          queue: {
            async schedule(job) {
              scheduledJobs.push({
                kind: job.kind,
                eventId: String(job.payload?.['eventId']),
                idempotencyKey: job.idempotencyKey,
              })
              return {} as JobRecord
            },
          },
        }
      : {}),
    hooks: {
      onChargeApproved: log('approved'),
      onChargeFailed: log('failed'),
      onChargeRefunded: log('refunded'),
      onChargeAuthorized: log('authorized'),
    },
  })
  return { store: params.store, provider, hookLog, scheduledJobs, module, setHookFailure: (hook) => (failing = hook) }
}

function webhook(body: { eventId: string; type: PaymentEventType; providerChargeId: string; paymentId?: string }) {
  return {
    provider: 'fake',
    headers: { [FAKE_PAYMENT_SECRET_HEADER]: SECRET },
    rawBody: JSON.stringify({
      eventId: body.eventId,
      type: body.type,
      occurredAt: '2026-12-02T12:00:00Z',
      subscriptionId: body.providerChargeId,
      transactionId: body.paymentId ?? 'pay_1',
      customerRef: 'reservation:r1',
      paymentMethod: 'pix',
    }),
  }
}

const baseCharge = (overrides: Record<string, unknown> = {}) => ({
  provider: 'fake',
  kind: CHARGE_KIND.PIX,
  amount: { cents: 10000, currency: 'BRL' },
  reference: 'reservation:r1',
  purpose: 'deposit',
  description: 'Sinal',
  idempotencyKey: `k-${Math.random().toString(36).slice(2)}`,
  expiresAt: IN_ONE_DAY(),
  ...overrides,
})

export function registerChargeScenarios(
  setup: (options?: {
    useQueue?: boolean
    withPreAuthorization?: boolean
    noProvider?: boolean
  }) => Promise<ScenarioContext>,
): void {
  async function approvedCharge(context: ScenarioContext, cents = 10000) {
    const { charge } = await context.module.useCases.createCharge(baseCharge({ amount: { cents, currency: 'BRL' } }))
    await context.module.useCases.ingestWebhook(
      webhook({
        eventId: `ev-${charge.id}`,
        type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
        providerChargeId: charge.providerChargeId!,
      }),
    )
    context.hookLog.length = 0
    return await context.module.useCases.getCharge(charge.id)
  }

  it('duas criações simultâneas com a mesma chave falam uma vez com o provedor', async () => {
    const context = await setup()
    const input = baseCharge({ idempotencyKey: 'order-1-pix' })
    const [first, second] = await Promise.all([
      context.module.useCases.createCharge(input),
      context.module.useCases.createCharge(input),
    ])
    expect(context.provider.calls.createCharge).toHaveLength(1)
    expect(first.charge.id).toBe(second.charge.id)
    expect([first.created, second.created].sort()).toEqual([false, true])
    expect(first.charge.pix?.copyPaste).toContain('000201')
    const again = await context.module.useCases.createCharge(input)
    expect(again.created).toBe(false)
    expect(context.provider.calls.createCharge).toHaveLength(1)
  })

  it('a mesma chave com outro valor é conflito', async () => {
    const context = await setup()
    await context.module.useCases.createCharge(baseCharge({ idempotencyKey: 'k1' }))
    await expect(
      context.module.useCases.createCharge(
        baseCharge({ idempotencyKey: 'k1', amount: { cents: 999, currency: 'BRL' } }),
      ),
    ).rejects.toMatchObject({ code: PAYMENT_ERROR_CODE.CHARGE_CONFLICT })
  })

  it('recusa tipo que o provedor não gera, entrada inválida e empresa sem provedor', async () => {
    const context = await setup()
    await expect(context.module.useCases.createCharge(baseCharge({ kind: CHARGE_KIND.BOLETO }))).rejects.toBeInstanceOf(
      PaymentProviderCapabilityMissingError,
    )
    await expect(
      context.module.useCases.createCharge(baseCharge({ amount: { cents: 10.5, currency: 'BRL' } })),
    ).rejects.toBeInstanceOf(ChargeValidationError)
    await expect(
      context.module.useCases.createCharge(baseCharge({ tenantKey: 'outra-empresa' })),
    ).rejects.toBeInstanceOf(PaymentProviderNotConfiguredError)
  })

  it('webhook aprovado baixa a cobrança, chama o gancho uma vez e o repetido não faz nada', async () => {
    const context = await setup()
    const { charge } = await context.module.useCases.createCharge(baseCharge())
    const event = webhook({
      eventId: 'ev-1',
      type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
      providerChargeId: charge.providerChargeId!,
    })
    expect((await context.module.useCases.ingestWebhook(event)).duplicate).toBe(false)
    expect((await context.module.useCases.ingestWebhook(event)).duplicate).toBe(true)
    const saved = await context.module.useCases.getCharge(charge.id)
    expect(saved.status).toBe(CHARGE_STATUS.APPROVED)
    expect(saved.providerPaymentId).toBe('pay_1')
    expect(context.hookLog).toEqual(['approved:approved:ev-1'])
  })

  it('webhook que chega 20 vezes ao mesmo tempo é tratado uma vez', async () => {
    const context = await setup()
    const { charge } = await context.module.useCases.createCharge(baseCharge())
    const event = webhook({
      eventId: 'ev-burst',
      type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
      providerChargeId: charge.providerChargeId!,
    })
    await Promise.all(Array.from({ length: 20 }, () => context.module.useCases.ingestWebhook(event)))
    expect(context.hookLog).toEqual(['approved:approved:ev-burst'])
  })

  it('o status só avança: aprovada não volta a pendente nem a falha', async () => {
    const context = await setup()
    const charge = await approvedCharge(context)
    for (const [eventId, type] of [
      ['late-pending', PAYMENT_EVENT_TYPE.PAYMENT_PENDING],
      ['late-failed', PAYMENT_EVENT_TYPE.PAYMENT_FAILED],
    ] as const) {
      await context.module.useCases.ingestWebhook(
        webhook({ eventId, type, providerChargeId: charge.providerChargeId! }),
      )
    }
    expect((await context.module.useCases.getCharge(charge.id)).status).toBe(CHARGE_STATUS.APPROVED)
    expect(context.hookLog).toEqual([])
    const events = await context.module.useCases.listWebhookEvents({ statuses: [WEBHOOK_EVENT_STATUS.IGNORED] })
    expect(events.map((event) => event.eventId).sort()).toEqual(['late-failed', 'late-pending'])
  })

  it('reembolso e chargeback chegam pelo webhook e chamam onChargeRefunded', async () => {
    const context = await setup()
    const charge = await approvedCharge(context)
    await context.module.useCases.ingestWebhook(
      webhook({
        eventId: 'cb',
        type: PAYMENT_EVENT_TYPE.PAYMENT_CHARGEBACK,
        providerChargeId: charge.providerChargeId!,
      }),
    )
    expect((await context.module.useCases.getCharge(charge.id)).status).toBe(CHARGE_STATUS.CHARGEBACK)
    expect(context.hookLog).toEqual(['refunded:chargeback:cb'])
  })

  it('aviso que chega antes da cobrança fica unmatched e o reprocesso conclui', async () => {
    const context = await setup()
    const early = webhook({ eventId: 'early', type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED, providerChargeId: 'fake_1' })
    expect((await context.module.useCases.ingestWebhook(early)).status).toBe(WEBHOOK_EVENT_STATUS.UNMATCHED)
    const { charge } = await context.module.useCases.createCharge(baseCharge())
    expect(charge.providerChargeId).toBe('fake_1')
    const summary = await context.module.useCases.reprocessFailedWebhookEvents()
    expect(summary).toEqual({ attempted: 1, failures: [] })
    expect((await context.module.useCases.getCharge(charge.id)).status).toBe(CHARGE_STATUS.APPROVED)
  })

  it('webhook com credencial errada não grava nada', async () => {
    const context = await setup()
    const event = webhook({ eventId: 'x', type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED, providerChargeId: 'fake_1' })
    await expect(
      context.module.useCases.ingestWebhook({ ...event, headers: { [FAKE_PAYMENT_SECRET_HEADER]: 'errado' } }),
    ).rejects.toBeInstanceOf(PaymentWebhookUnauthorizedError)
    expect(
      await context.module.useCases.listWebhookEvents({ statuses: Object.values(WEBHOOK_EVENT_STATUS) }),
    ).toHaveLength(0)
  })

  it('com fila: o webhook só enfileira e o handler do job faz a baixa', async () => {
    const context = await setup({ useQueue: true })
    const { charge } = await context.module.useCases.createCharge(baseCharge())
    const event = webhook({
      eventId: 'ev-q',
      type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
      providerChargeId: charge.providerChargeId!,
    })
    const result = await context.module.useCases.ingestWebhook(event)
    expect(result.status).toBe(WEBHOOK_EVENT_STATUS.RECEIVED)
    expect((await context.module.useCases.getCharge(charge.id)).status).toBe(CHARGE_STATUS.PENDING)
    expect(context.scheduledJobs).toEqual([
      { kind: 'payment.process-webhook-event', eventId: result.eventId, idempotencyKey: 'payment-webhook:fake:ev-q' },
    ])
    const handler = context.module.jobHandlers['payment.process-webhook-event']!
    await handler({
      job: { payload: { eventId: result.eventId } } as unknown as JobRecord,
      signal: new AbortController().signal,
    } satisfies JobExecution)
    expect((await context.module.useCases.getCharge(charge.id)).status).toBe(CHARGE_STATUS.APPROVED)
    await expect(
      handler({
        job: { payload: { eventId: result.eventId } } as unknown as JobRecord,
        signal: new AbortController().signal,
      }),
    ).resolves.toBeUndefined()
    expect(context.hookLog).toEqual(['approved:approved:ev-q'])
    await expect(
      handler({
        job: { payload: { eventId: '00000000-0000-4000-8000-000000000000' } } as unknown as JobRecord,
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ isPermanentJobError: true })
  })

  it('com fila: aviso sem cobrança faz o job falhar para a fila repetir', async () => {
    const context = await setup({ useQueue: true })
    const result = await context.module.useCases.ingestWebhook(
      webhook({ eventId: 'orphan', type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED, providerChargeId: 'nope' }),
    )
    const handler = context.module.jobHandlers['payment.process-webhook-event']!
    await expect(
      handler({
        job: { payload: { eventId: result.eventId } } as unknown as JobRecord,
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow('nenhuma cobrança')
  })

  it('recuperação enfileira o aviso gravado que nunca foi tratado', async () => {
    const context = await setup({ useQueue: true })
    const { charge } = await context.module.useCases.createCharge(baseCharge())
    await context.module.useCases.ingestWebhook(
      webhook({
        eventId: 'ev-r',
        type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
        providerChargeId: charge.providerChargeId!,
      }),
    )
    context.scheduledJobs.length = 0
    const summary = await context.module.useCases.recoverPendingWebhookEvents({ olderThanMs: -60_000 })
    expect(summary).toEqual({ attempted: 1, failures: [] })
    expect(context.scheduledJobs).toHaveLength(1)
  })

  it('gancho que falhou roda de novo no reprocesso, sem repetir a mudança', async () => {
    const context = await setup()
    const { charge } = await context.module.useCases.createCharge(baseCharge())
    const event = webhook({
      eventId: 'ev-h',
      type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
      providerChargeId: charge.providerChargeId!,
    })
    context.setHookFailure('approved')
    await expect(context.module.useCases.ingestWebhook(event)).rejects.toThrow('host fora do ar')
    expect((await context.module.useCases.getCharge(charge.id)).status).toBe(CHARGE_STATUS.APPROVED)
    context.setHookFailure(undefined)
    const second = await context.module.useCases.ingestWebhook(event)
    expect(second.duplicate).toBe(true)
    await context.module.useCases.ingestWebhook(event)
    expect(context.hookLog).toEqual(['approved:approved:ev-h'])
  })

  it('balcão registra débito, dinheiro e transferência; Pix, cartão e boleto à mão são recusados', async () => {
    const context = await setup()
    const input = {
      reference: 'reservation:r1',
      purpose: 'balance',
      amount: { cents: 5000, currency: 'BRL' },
      method: 'cash',
      recordedBy: 'user-1',
      idempotencyKey: 'desk-1',
      receiptObjectKey: 'receipts/abc.pdf',
    }
    const { charge, created } = await context.module.useCases.recordManualCharge(input)
    expect(created).toBe(true)
    expect(charge).toMatchObject({
      status: 'approved',
      kind: 'desk',
      manualMethod: 'cash',
      recordedBy: 'user-1',
      receiptObjectKey: 'receipts/abc.pdf',
    })
    expect((await context.module.useCases.recordManualCharge(input)).created).toBe(false)
    expect(context.hookLog).toEqual([`approved:approved:manual`])
    for (const method of ['pix', 'credit_card', 'boleto']) {
      await expect(
        context.module.useCases.recordManualCharge({ ...input, method, idempotencyKey: `desk-${method}` }),
      ).rejects.toBeInstanceOf(ChargeValidationError)
    }
    await expect(
      context.module.useCases.recordManualCharge({ ...input, idempotencyKey: 'd2', recordedBy: ' ' }),
    ).rejects.toBeInstanceOf(ChargeValidationError)
  })

  it('cancela cobrança pendente no provedor; paga não cancela', async () => {
    const context = await setup()
    const { charge } = await context.module.useCases.createCharge(baseCharge())
    const cancelled = await context.module.useCases.cancelCharge({ chargeId: charge.id })
    expect(cancelled).toMatchObject({ status: 'failed', statusReason: 'cancelled' })
    expect(context.provider.calls.cancelCharge).toEqual([charge.providerChargeId ?? ''])
    expect(context.hookLog).toEqual(['failed:failed:cancel'])
    await context.module.useCases.cancelCharge({ chargeId: charge.id })
    expect(context.provider.calls.cancelCharge).toHaveLength(1)
    const paid = await approvedCharge(context)
    await expect(context.module.useCases.cancelCharge({ chargeId: paid.id })).rejects.toBeInstanceOf(
      ChargeInvalidStateError,
    )
  })

  it('caução: pré-autoriza, captura e baixa; sem a capacidade é erro claro', async () => {
    const context = await setup()
    const { charge } = await context.module.useCases.preAuthorize({
      provider: 'fake',
      amount: { cents: 20000, currency: 'BRL' },
      reference: 'reservation:r1',
      purpose: 'security_deposit',
      description: 'Caução',
      idempotencyKey: 'pre-1',
      cardToken: 'tok_1',
      payerIp: '203.0.113.9',
    })
    expect(charge.status).toBe(CHARGE_STATUS.AUTHORIZED)
    const captured = await context.module.useCases.captureCharge({ chargeId: charge.id })
    expect(captured.status).toBe(CHARGE_STATUS.APPROVED)
    expect(context.hookLog).toEqual(['approved:approved:capture'])
    expect((await context.module.useCases.captureCharge({ chargeId: charge.id })).status).toBe(CHARGE_STATUS.APPROVED)
    expect(context.provider.calls.captureCharge).toHaveLength(1)

    const plain = await setup({ withPreAuthorization: false })
    await expect(
      plain.module.useCases.preAuthorize({
        provider: 'fake',
        amount: { cents: 100, currency: 'BRL' },
        reference: 'r',
        purpose: 'p',
        description: 'd',
        idempotencyKey: 'pre-2',
        cardToken: 'tok',
        payerIp: '203.0.113.9',
      }),
    ).rejects.toBeInstanceOf(PaymentProviderCapabilityMissingError)
  })

  it('estorno: dupla de pessoas, parcial e total, e uma chamada só ao provedor', async () => {
    const context = await setup()
    const charge = await approvedCharge(context)
    const useCases = context.module.useCases
    await expect(
      useCases.proposeRefund({ chargeId: charge.id, amountCents: 20000, reason: 'x', proposedBy: 'ana' }),
    ).rejects.toBeInstanceOf(RefundInvalidError)
    const proposal = await useCases.proposeRefund({
      chargeId: charge.id,
      amountCents: 4000,
      reason: 'cancelou',
      proposedBy: 'ana',
      idempotencyKey: 'rf-1',
    })
    expect(
      (
        await useCases.proposeRefund({
          chargeId: charge.id,
          amountCents: 4000,
          reason: 'cancelou',
          proposedBy: 'ana',
          idempotencyKey: 'rf-1',
        })
      ).id,
    ).toBe(proposal.id)
    await expect(useCases.sendRefund({ refundId: proposal.id })).rejects.toBeInstanceOf(RefundInvalidError)
    await expect(useCases.approveRefund({ refundId: proposal.id, approvedBy: 'ana' })).rejects.toBeInstanceOf(
      RefundSameActorError,
    )
    const approved = await useCases.approveRefund({ refundId: proposal.id, approvedBy: 'bia' })
    expect(approved).toMatchObject({ status: 'approved', approvedBy: 'bia', proposedBy: 'ana' })

    const results = await Promise.all(
      [useCases.sendRefund({ refundId: proposal.id }), useCases.sendRefund({ refundId: proposal.id })].map((call) =>
        call.catch((error: unknown) => error),
      ),
    )
    expect(context.provider.calls.refundCharge).toHaveLength(1)
    expect(context.provider.calls.refundCharge[0]).toMatchObject({
      paymentId: 'pay_1',
      idempotencyKey: 'rf-1',
      cents: 4000,
    })
    expect(results.some((result) => (result as { refund?: { status: string } }).refund?.status === 'sent')).toBe(true)
    let current = await useCases.getCharge(charge.id)
    expect(current).toMatchObject({ status: 'approved', refundedCents: 4000 })

    await expect(
      useCases.proposeRefund({ chargeId: charge.id, amountCents: 6001, reason: 'x', proposedBy: 'ana' }),
    ).rejects.toBeInstanceOf(RefundInvalidError)
    const rest = await useCases.proposeRefund({ chargeId: charge.id, reason: 'resto', proposedBy: 'ana' })
    expect(rest.amountCents).toBe(6000)
    await useCases.approveRefund({ refundId: rest.id, approvedBy: 'bia' })
    await useCases.sendRefund({ refundId: rest.id })
    current = await useCases.getCharge(charge.id)
    expect(current).toMatchObject({ status: 'refunded', refundedCents: 10000 })
    expect(context.hookLog).toEqual(['refunded:refunded:refund'])
    expect(await useCases.listRefunds({ chargeId: charge.id })).toHaveLength(2)
  })

  it('resultado desconhecido nunca reenvia sozinho; a reconciliação usa a mesma chave', async () => {
    const context = await setup()
    const charge = await approvedCharge(context)
    const { useCases } = context.module
    const proposal = await useCases.proposeRefund({
      chargeId: charge.id,
      reason: 'x',
      proposedBy: 'ana',
      idempotencyKey: 'rf-u',
    })
    await useCases.approveRefund({ refundId: proposal.id, approvedBy: 'bia' })
    context.provider.refundBehavior = 'unknown'
    const unknown = await useCases.sendRefund({ refundId: proposal.id })
    expect(unknown.refund.status).toBe(REFUND_RECORD_STATUS.OUTCOME_UNKNOWN)
    expect(unknown.refund.lastError).toBeTruthy()
    await expect(useCases.sendRefund({ refundId: proposal.id })).rejects.toBeInstanceOf(RefundInvalidError)
    expect(context.provider.calls.refundCharge).toHaveLength(1)
    context.provider.refundBehavior = 'approved'
    const reconciled = await useCases.reconcileRefund({ refundId: proposal.id })
    expect(reconciled.refund.status).toBe(REFUND_RECORD_STATUS.SENT)
    expect(context.provider.calls.refundCharge.map((call) => call.idempotencyKey)).toEqual(['rf-u', 'rf-u'])
    expect(reconciled.charge.status).toBe(CHARGE_STATUS.REFUNDED)
    await expect(useCases.reconcileRefund({ refundId: proposal.id })).rejects.toBeInstanceOf(RefundInvalidError)
  })

  it('provedor fora do ar mantém o estorno aprovado para repetir; recusa definitiva vira failed e pode ser repetida', async () => {
    const context = await setup()
    const charge = await approvedCharge(context)
    const { useCases } = context.module
    const proposal = await useCases.proposeRefund({ chargeId: charge.id, reason: 'x', proposedBy: 'ana' })
    await useCases.approveRefund({ refundId: proposal.id, approvedBy: 'bia' })
    context.provider.refundBehavior = 'unavailable'
    await expect(useCases.sendRefund({ refundId: proposal.id })).rejects.toMatchObject({
      code: PAYMENT_ERROR_CODE.PROVIDER_UNAVAILABLE,
    })
    expect((await context.store.findRefundById(proposal.id))?.status).toBe(REFUND_RECORD_STATUS.APPROVED)
    context.provider.refundBehavior = 'refused'
    expect((await useCases.sendRefund({ refundId: proposal.id })).refund.status).toBe(REFUND_RECORD_STATUS.FAILED)
    context.provider.refundBehavior = 'failed'
    expect((await useCases.retryRefund({ refundId: proposal.id })).refund.status).toBe(REFUND_RECORD_STATUS.FAILED)
    context.provider.refundBehavior = 'approved'
    expect((await useCases.retryRefund({ refundId: proposal.id })).refund.status).toBe(REFUND_RECORD_STATUS.SENT)
    await expect(useCases.retryRefund({ refundId: proposal.id })).rejects.toBeInstanceOf(RefundInvalidError)
  })

  it('estorno de cobrança do balcão não chama provedor', async () => {
    const context = await setup()
    const { charge } = await context.module.useCases.recordManualCharge({
      reference: 'reservation:r1',
      purpose: 'deposit',
      amount: { cents: 3000, currency: 'BRL' },
      method: 'debit',
      recordedBy: 'u',
      idempotencyKey: 'desk-r',
    })
    const { useCases } = context.module
    const proposal = await useCases.proposeRefund({ chargeId: charge.id, reason: 'x', proposedBy: 'ana' })
    await useCases.approveRefund({ refundId: proposal.id, approvedBy: 'bia' })
    const result = await useCases.sendRefund({ refundId: proposal.id })
    expect(result.charge.status).toBe(CHARGE_STATUS.REFUNDED)
    expect(context.provider.calls.refundCharge).toHaveLength(0)
  })

  it('listByReference mostra o status de cada cobrança da referência', async () => {
    const context = await setup()
    await context.module.useCases.createCharge(baseCharge({ idempotencyKey: 'a', purpose: 'deposit' }))
    await context.module.useCases.createCharge(
      baseCharge({ idempotencyKey: 'b', purpose: 'balance', kind: CHARGE_KIND.PAYMENT_LINK }),
    )
    const list = await context.module.useCases.listByReference({ reference: 'reservation:r1' })
    expect(list.map((charge) => [charge.purpose, charge.status])).toEqual([
      ['deposit', 'pending'],
      ['balance', 'pending'],
    ])
    expect(await context.module.useCases.listByReference({ reference: 'reservation:outra' })).toEqual([])
  })
}
