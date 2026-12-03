/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Estorno em duas mãos: proposta → aprovada por OUTRA pessoa → enviada. Quem pode propor e aprovar é
 * decisão do host (permissão dele); o módulo só grava os atores e recusa a mesma pessoa nos dois passos.
 *
 * `outcome_unknown` nunca reenvia sozinho: o provedor pode ter devolvido. A equipe chama `reconcileRefund`,
 * que repete a chamada com a MESMA chave (o provedor confere o estado antes de devolver de novo).
 */

import { randomUUID } from 'node:crypto'

import {
  CHARGE_STATUS,
  PAYMENT_ERROR_CODE,
  PaymentError,
  PaymentProviderCapabilityMissingError,
  REFUND_PROVIDER_REJECTED_CODE,
  REFUND_STATUS,
  isTemporaryPaymentError,
  supportsRefunds,
} from '@adatechnology/payment-contracts'

import {
  CHARGE_PROVIDER_MANUAL,
  MAX_ERROR_LENGTH,
  REFUND_RECORD_STATUS,
  REFUND_STATUS_HOLDING_AMOUNT,
} from './charge.constant'
import type { RefundRecordStatus } from './charge.constant'
import {
  ChargeInvalidStateError,
  RefundConflictError,
  RefundInvalidError,
  RefundNotFoundError,
  RefundSameActorError,
} from './charge.errors'
import type { ChargeDeps, StoredCharge, StoredRefund } from './charge.types'
import { fireChargeHook, localEventId, serializeThenFireHooks } from './chargeHooks'
import type { DeferHook } from './chargeHooks'
import type { createChargeOperations } from './charges'
import { assertNonEmpty, truncateError } from './chargeValidation'

export type ProposeRefundInput = {
  readonly chargeId: string
  readonly tenantKey?: string
  /** Sem valor, propõe devolver tudo o que ainda não foi devolvido. */
  readonly amountCents?: number | undefined
  readonly reason: string
  readonly proposedBy: string
  /** Repetir a proposta com a mesma chave devolve a que já existe. */
  readonly idempotencyKey?: string | undefined
}

export type RefundResult = { readonly refund: StoredRefund; readonly charge: StoredCharge }

type RefundOperations = ReturnType<typeof createRefundOperations>

export function createRefundOperations(
  deps: ChargeDeps,
  charges: Pick<ReturnType<typeof createChargeOperations>, 'requireCharge' | 'requireProvider'>,
) {
  const { store } = deps

  /** Com `tenantKey`, estorno de outra empresa é "não encontrado". */
  async function requireRefund(id: string, tenantKey?: string): Promise<StoredRefund> {
    const refund = await store.findRefundById(id)
    if (!refund || (tenantKey !== undefined && refund.tenantKey !== tenantKey)) throw new RefundNotFoundError(id)
    return refund
  }

  async function settle(
    refund: StoredRefund,
    from: readonly RefundRecordStatus[],
    to: RefundRecordStatus,
    failure?: { readonly message: string; readonly code: string },
  ) {
    const saved = await store.transitionRefund({
      id: refund.id,
      from,
      to,
      lastError: failure?.message,
      lastErrorCode: failure?.code,
      at: deps.now(),
    })
    return saved ?? requireRefund(refund.id)
  }

  /** O teto vale a cada passo: o que está ocupando valor (inclusive este estorno) nunca passa da cobrança. */
  async function assertWithinCap(charge: StoredCharge, refund: StoredRefund): Promise<void> {
    const held = await store.sumHeldRefundCents(charge.id)
    const holdsAmount = REFUND_STATUS_HOLDING_AMOUNT.includes(refund.status)
    if ((holdsAmount ? held : held + refund.amountCents) > charge.amountCents) {
      throw new RefundInvalidError('passa do valor que resta devolver na cobrança')
    }
  }

  /** Cobrança paga; `refunded` só vale na reconciliação, quando o aviso do provedor pode ter chegado antes. */
  function assertChargeRefundable(charge: StoredCharge, from: readonly RefundRecordStatus[]): void {
    const isReconciling = from.includes(REFUND_RECORD_STATUS.OUTCOME_UNKNOWN)
    const ok = charge.status === CHARGE_STATUS.APPROVED || (isReconciling && charge.status === CHARGE_STATUS.REFUNDED)
    if (!ok) throw new ChargeInvalidStateError({ id: charge.id, status: charge.status, operation: 'estornar' })
  }

  async function complete(
    refund: StoredRefund,
    providerRefundId: string | null,
    defer: DeferHook,
  ): Promise<RefundResult> {
    const done = await store.completeRefund({ id: refund.id, providerRefundId, at: deps.now() })
    if (!done) return { refund: await requireRefund(refund.id), charge: await charges.requireCharge(refund.chargeId) }
    if (done.chargeRefunded) {
      defer(() =>
        fireChargeHook(deps, {
          charge: done.charge,
          eventId: localEventId('refund', done.charge),
          previousStatus: done.previousChargeStatus,
        }),
      )
    }
    return { refund: done.refund, charge: done.charge }
  }

  /** Fala com o provedor. `from` diz de que estado a chamada parte (aprovado, ou desconhecido na reconciliação). */
  async function execute(
    refund: StoredRefund,
    from: readonly RefundRecordStatus[],
    defer: DeferHook,
  ): Promise<RefundResult> {
    const charge = await charges.requireCharge(refund.chargeId)
    assertChargeRefundable(charge, from)
    await assertWithinCap(charge, refund)
    if (charge.provider === CHARGE_PROVIDER_MANUAL) return complete(refund, null, defer)
    const provider = await charges.requireProvider(charge.tenantKey, charge.provider)
    if (!supportsRefunds(provider)) throw new PaymentProviderCapabilityMissingError(provider.name, 'estorno')
    if (!charge.providerPaymentId) throw new RefundInvalidError('a cobrança ainda não tem pagamento no provedor')
    try {
      const remote = await provider.refundCharge({
        paymentId: charge.providerPaymentId,
        amount: { cents: refund.amountCents, currency: charge.currency },
        idempotencyKey: refund.idempotencyKey,
      })
      if (remote.status === REFUND_STATUS.FAILED) {
        const failed = await settle(refund, from, REFUND_RECORD_STATUS.FAILED, {
          message: 'recusado pelo provedor',
          code: REFUND_PROVIDER_REJECTED_CODE,
        })
        return { refund: failed, charge }
      }
      return await complete(refund, remote.id, defer)
    } catch (error) {
      const failure = {
        message: truncateError(error, MAX_ERROR_LENGTH),
        code: error instanceof PaymentError ? error.code : PAYMENT_ERROR_CODE.OUTCOME_UNKNOWN,
      }
      if (isTemporaryPaymentError(error)) {
        // Temporário: a chamada não chegou a executar; segue no mesmo estado e o host repete o envio.
        await settle(refund, from, from[0] ?? REFUND_RECORD_STATUS.APPROVED, failure)
        throw error
      }
      const isPermanent = error instanceof PaymentError && error.code !== PAYMENT_ERROR_CODE.OUTCOME_UNKNOWN
      const to = isPermanent ? REFUND_RECORD_STATUS.FAILED : REFUND_RECORD_STATUS.OUTCOME_UNKNOWN
      const saved = await settle(refund, from, to, failure)
      deps.logger?.warn('payment: estorno sem confirmação do provedor', { refundId: refund.id, status: to })
      return { refund: saved, charge }
    }
  }

  /**
   * Todo passo de estorno de uma cobrança roda sob a MESMA tranca (`refund-charge:<id>`): o teto é conferido
   * e o envio feito sem outro estorno da mesma cobrança no meio. Descobre a cobrança lendo o estorno antes
   * de trancar e relê dentro da tranca.
   */
  async function underChargeLock<T>(
    params: { readonly refundId: string; readonly tenantKey?: string | undefined },
    work: (refund: StoredRefund, defer: DeferHook) => Promise<T>,
  ): Promise<T> {
    const { refundId, tenantKey } = params
    const first = await requireRefund(refundId, tenantKey)
    return serializeThenFireHooks(deps, `refund-charge:${first.chargeId}`, async (defer) =>
      work(await requireRefund(refundId, tenantKey), defer),
    )
  }

  return {
    async proposeRefund(input: ProposeRefundInput): Promise<StoredRefund> {
      assertNonEmpty(input.reason, 'reason')
      assertNonEmpty(input.proposedBy, 'proposedBy')
      return store.serialize(`refund-charge:${input.chargeId}`, async () => {
        const charge = await charges.requireCharge(input.chargeId, input.tenantKey)
        if (input.idempotencyKey) {
          // A chave vem primeiro: repetir a mesma proposta devolve a que existe, mesmo que o teto já tenha mudado.
          const existing = await store.findRefundByKey({
            tenantKey: charge.tenantKey,
            idempotencyKey: input.idempotencyKey,
          })
          if (existing) {
            const sameIntent =
              existing.chargeId === charge.id &&
              (input.amountCents === undefined || input.amountCents === existing.amountCents)
            if (!sameIntent) throw new RefundConflictError()
            return existing
          }
        }
        if (charge.status !== CHARGE_STATUS.APPROVED) {
          throw new ChargeInvalidStateError({ id: charge.id, status: charge.status, operation: 'estornar' })
        }
        const remaining = charge.amountCents - (await store.sumHeldRefundCents(charge.id))
        const amountCents = input.amountCents ?? remaining
        if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new RefundInvalidError('valor inválido')
        if (amountCents > remaining) throw new RefundInvalidError(`passa do que resta devolver (${remaining} centavos)`)
        const { row } = await store.insertRefund({
          chargeId: charge.id,
          tenantKey: charge.tenantKey,
          amountCents,
          reason: input.reason,
          proposedBy: input.proposedBy,
          idempotencyKey: input.idempotencyKey ?? `refund:${charge.id}:${randomUUID()}`,
        })
        return row
      })
    },

    async approveRefund(params: {
      readonly refundId: string
      readonly approvedBy: string
      readonly tenantKey?: string
    }): Promise<StoredRefund> {
      assertNonEmpty(params.approvedBy, 'approvedBy')
      const refund = await requireRefund(params.refundId, params.tenantKey)
      if (refund.proposedBy === params.approvedBy) throw new RefundSameActorError()
      if (refund.status === REFUND_RECORD_STATUS.APPROVED && refund.approvedBy === params.approvedBy) return refund
      const saved = await store.transitionRefund({
        id: refund.id,
        from: [REFUND_RECORD_STATUS.PROPOSED],
        to: REFUND_RECORD_STATUS.APPROVED,
        approvedBy: params.approvedBy,
        at: deps.now(),
      })
      if (!saved) throw new RefundInvalidError(`o estorno está "${refund.status}" e não pode ser aprovado`)
      return saved
    },

    /** Envia ao provedor um estorno aprovado. Duas chamadas ao mesmo tempo: só uma envia. */
    async sendRefund(params: { readonly refundId: string; readonly tenantKey?: string }): Promise<RefundResult> {
      return underChargeLock(params, async (refund, defer) => {
        if (refund.status === REFUND_RECORD_STATUS.SENT) {
          return { refund, charge: await charges.requireCharge(refund.chargeId) }
        }
        if (refund.status !== REFUND_RECORD_STATUS.APPROVED) {
          throw new RefundInvalidError(`o estorno está "${refund.status}"; só o aprovado é enviado`)
        }
        return execute(refund, [REFUND_RECORD_STATUS.APPROVED], defer)
      })
    },

    /** Estorno que o provedor recusou: confere o teto de novo, volta a aprovado e tenta, com a mesma chave. */
    async retryRefund(params: { readonly refundId: string; readonly tenantKey?: string }): Promise<RefundResult> {
      return underChargeLock(params, async (refund, defer) => {
        if (refund.status !== REFUND_RECORD_STATUS.FAILED) {
          throw new RefundInvalidError(`o estorno está "${refund.status}"; só o que falhou é repetido`)
        }
        const charge = await charges.requireCharge(refund.chargeId)
        assertChargeRefundable(charge, [REFUND_RECORD_STATUS.APPROVED])
        await assertWithinCap(charge, refund)
        const approved = await settle(refund, [REFUND_RECORD_STATUS.FAILED], REFUND_RECORD_STATUS.APPROVED)
        return execute(approved, [REFUND_RECORD_STATUS.APPROVED], defer)
      })
    },

    /** Ação da equipe sobre `outcome_unknown`: pergunta de novo ao provedor com a mesma chave. Nunca automática. */
    async reconcileRefund(params: { readonly refundId: string; readonly tenantKey?: string }): Promise<RefundResult> {
      return underChargeLock(params, async (refund, defer) => {
        if (refund.status !== REFUND_RECORD_STATUS.OUTCOME_UNKNOWN) {
          throw new RefundInvalidError(
            `o estorno está "${refund.status}"; só o de resultado desconhecido se reconcilia`,
          )
        }
        return execute(refund, [REFUND_RECORD_STATUS.OUTCOME_UNKNOWN], defer)
      })
    },

    /** Só os estornos de uma cobrança da empresa informada (padrão: a do módulo). */
    async listRefunds(params: {
      readonly chargeId: string
      readonly tenantKey?: string
    }): Promise<readonly StoredRefund[]> {
      await charges.requireCharge(params.chargeId, params.tenantKey ?? deps.defaultTenantKey)
      return store.listRefunds(params.chargeId)
    },
  }
}

export type { RefundOperations }
