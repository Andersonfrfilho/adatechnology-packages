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
  REFUND_STATUS,
  isTemporaryPaymentError,
  supportsRefunds,
} from '@adatechnology/payment-contracts'

import { CHARGE_PROVIDER_MANUAL, MAX_ERROR_LENGTH, REFUND_RECORD_STATUS } from './charge.constant'
import type { RefundRecordStatus } from './charge.constant'
import { ChargeInvalidStateError, RefundInvalidError, RefundNotFoundError, RefundSameActorError } from './charge.errors'
import type { ChargeDeps, StoredCharge, StoredRefund } from './charge.types'
import { fireChargeHook, localEventId } from './chargeHooks'
import type { createChargeOperations } from './charges'
import { assertNonEmpty, truncateError } from './chargeValidation'

export type ProposeRefundInput = {
  readonly chargeId: string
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

  async function requireRefund(id: string): Promise<StoredRefund> {
    const refund = await store.findRefundById(id)
    if (!refund) throw new RefundNotFoundError(id)
    return refund
  }

  async function settle(
    refund: StoredRefund,
    from: readonly RefundRecordStatus[],
    to: RefundRecordStatus,
    lastError?: string,
  ) {
    const saved = await store.transitionRefund({ id: refund.id, from, to, lastError, at: deps.now() })
    return saved ?? requireRefund(refund.id)
  }

  async function complete(refund: StoredRefund, providerRefundId: string | null): Promise<RefundResult> {
    const done = await store.completeRefund({ id: refund.id, providerRefundId, at: deps.now() })
    if (!done) return { refund: await requireRefund(refund.id), charge: await charges.requireCharge(refund.chargeId) }
    if (done.chargeRefunded) {
      await fireChargeHook(deps, {
        charge: done.charge,
        eventId: localEventId('refund', done.charge),
        previousStatus: done.previousChargeStatus,
      })
    }
    return { refund: done.refund, charge: done.charge }
  }

  /** Fala com o provedor. `from` diz de que estado a chamada parte (aprovado, ou desconhecido na reconciliação). */
  async function execute(refund: StoredRefund, from: readonly RefundRecordStatus[]): Promise<RefundResult> {
    const charge = await charges.requireCharge(refund.chargeId)
    if (charge.provider === CHARGE_PROVIDER_MANUAL) return complete(refund, null)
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
        const failed = await settle(refund, from, REFUND_RECORD_STATUS.FAILED, 'recusado pelo provedor')
        return { refund: failed, charge }
      }
      return await complete(refund, remote.id)
    } catch (error) {
      const message = truncateError(error, MAX_ERROR_LENGTH)
      if (isTemporaryPaymentError(error)) {
        // Temporário: a chamada não chegou a executar; segue aprovado e o host repete o envio.
        await settle(refund, from, from[0] ?? REFUND_RECORD_STATUS.APPROVED, message)
        throw error
      }
      const isPermanent = error instanceof PaymentError && error.code !== PAYMENT_ERROR_CODE.OUTCOME_UNKNOWN
      const to = isPermanent ? REFUND_RECORD_STATUS.FAILED : REFUND_RECORD_STATUS.OUTCOME_UNKNOWN
      const saved = await settle(refund, from, to, message)
      deps.logger?.warn('payment: estorno sem confirmação do provedor', { refundId: refund.id, status: to })
      return { refund: saved, charge }
    }
  }

  return {
    async proposeRefund(input: ProposeRefundInput): Promise<StoredRefund> {
      assertNonEmpty(input.reason, 'reason')
      assertNonEmpty(input.proposedBy, 'proposedBy')
      return store.serialize(`refund-charge:${input.chargeId}`, async () => {
        const charge = await charges.requireCharge(input.chargeId)
        if (charge.status !== CHARGE_STATUS.APPROVED) {
          throw new ChargeInvalidStateError({ id: charge.id, status: charge.status, operation: 'estornar' })
        }
        const remaining = charge.amountCents - (await store.sumHeldRefundCents(charge.id))
        const amountCents = input.amountCents ?? remaining
        if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new RefundInvalidError('valor inválido')
        if (amountCents > remaining) throw new RefundInvalidError(`passa do que resta devolver (${remaining} centavos)`)
        const { row } = await store.insertRefund({
          chargeId: charge.id,
          amountCents,
          reason: input.reason,
          proposedBy: input.proposedBy,
          idempotencyKey: input.idempotencyKey ?? `refund:${charge.id}:${randomUUID()}`,
        })
        return row
      })
    },

    async approveRefund(params: { readonly refundId: string; readonly approvedBy: string }): Promise<StoredRefund> {
      assertNonEmpty(params.approvedBy, 'approvedBy')
      const refund = await requireRefund(params.refundId)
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
    async sendRefund(params: { readonly refundId: string }): Promise<RefundResult> {
      return store.serialize(`refund:${params.refundId}`, async () => {
        const refund = await requireRefund(params.refundId)
        if (refund.status === REFUND_RECORD_STATUS.SENT) {
          return { refund, charge: await charges.requireCharge(refund.chargeId) }
        }
        if (refund.status !== REFUND_RECORD_STATUS.APPROVED) {
          throw new RefundInvalidError(`o estorno está "${refund.status}"; só o aprovado é enviado`)
        }
        return execute(refund, [REFUND_RECORD_STATUS.APPROVED])
      })
    },

    /** Estorno que o provedor recusou: volta a aprovado e tenta de novo, com a mesma chave. */
    async retryRefund(params: { readonly refundId: string }): Promise<RefundResult> {
      return store.serialize(`refund:${params.refundId}`, async () => {
        const refund = await requireRefund(params.refundId)
        if (refund.status !== REFUND_RECORD_STATUS.FAILED) {
          throw new RefundInvalidError(`o estorno está "${refund.status}"; só o que falhou é repetido`)
        }
        const approved = await settle(refund, [REFUND_RECORD_STATUS.FAILED], REFUND_RECORD_STATUS.APPROVED)
        return execute(approved, [REFUND_RECORD_STATUS.APPROVED])
      })
    },

    /** Ação da equipe sobre `outcome_unknown`: pergunta de novo ao provedor com a mesma chave. Nunca automática. */
    async reconcileRefund(params: { readonly refundId: string }): Promise<RefundResult> {
      return store.serialize(`refund:${params.refundId}`, async () => {
        const refund = await requireRefund(params.refundId)
        if (refund.status !== REFUND_RECORD_STATUS.OUTCOME_UNKNOWN) {
          throw new RefundInvalidError(
            `o estorno está "${refund.status}"; só o de resultado desconhecido se reconcilia`,
          )
        }
        return execute(refund, [REFUND_RECORD_STATUS.OUTCOME_UNKNOWN])
      })
    },

    async listRefunds(params: { readonly chargeId: string }): Promise<readonly StoredRefund[]> {
      return store.listRefunds(params.chargeId)
    },
  }
}

export type { RefundOperations }
