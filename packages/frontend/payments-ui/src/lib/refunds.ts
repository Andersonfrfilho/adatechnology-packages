/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Regras de tela do estorno, espelhando o módulo: o teto é o que ainda não está reservado por outro
 * estorno, e quem propôs não aprova. O módulo confere de novo — aqui só evitamos o clique inútil.
 */

import {
  CHARGE_STATUS,
  REFUND_STATUS,
  REFUND_STATUS_HOLDING_AMOUNT,
  type Charge,
  type Refund,
} from '../types/payments.types'

export const REFUND_AMOUNT_ERROR = {
  REQUIRED: 'required',
  TOO_HIGH: 'tooHigh',
} as const
export type RefundAmountError = (typeof REFUND_AMOUNT_ERROR)[keyof typeof REFUND_AMOUNT_ERROR]

export function remainingRefundableCents(charge: Pick<Charge, 'amountCents'>, refunds: readonly Refund[]): number {
  const held = refunds
    .filter((refund) => REFUND_STATUS_HOLDING_AMOUNT.includes(refund.status))
    .reduce((sum, refund) => sum + refund.amountCents, 0)
  return Math.max(0, charge.amountCents - held)
}

export function validateRefundAmount(
  amountCents: number | null,
  remainingCents: number,
): RefundAmountError | undefined {
  if (amountCents === null || amountCents <= 0) return REFUND_AMOUNT_ERROR.REQUIRED
  if (amountCents > remainingCents) return REFUND_AMOUNT_ERROR.TOO_HIGH
  return undefined
}

export function canProposeRefund(charge: Pick<Charge, 'status'>, remainingCents: number): boolean {
  return charge.status === CHARGE_STATUS.APPROVED && remainingCents > 0
}

export type RefundApproval = { readonly isAllowed: boolean; readonly blockedBy?: 'sameActor' | 'unknownActor' }

/** Aprovar exige outra pessoa. Sem saber quem está logado, a tela não arrisca: bloqueia. */
export function refundApproval(refund: Pick<Refund, 'proposedBy'>, actorId: string | undefined): RefundApproval {
  if (!actorId) return { isAllowed: false, blockedBy: 'unknownActor' }
  if (refund.proposedBy === actorId) return { isAllowed: false, blockedBy: 'sameActor' }
  return { isAllowed: true }
}

export type RefundActionSet = {
  readonly canApprove: boolean
  readonly canSend: boolean
  readonly canRetry: boolean
  readonly canReconcile: boolean
}

export function refundActionSet(refund: Pick<Refund, 'status'>): RefundActionSet {
  return {
    canApprove: refund.status === REFUND_STATUS.PROPOSED,
    canSend: refund.status === REFUND_STATUS.APPROVED,
    canRetry: refund.status === REFUND_STATUS.FAILED,
    canReconcile: refund.status === REFUND_STATUS.OUTCOME_UNKNOWN,
  }
}

/** Chave de idempotência da proposta; `getRandomValues` cobre o host servido sem HTTPS. */
export function createIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
