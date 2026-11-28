/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Máquina de estados do pedido. Uma regra só, usada pelo módulo (para recusar) e pela tela (para esconder botão).
 *
 *   draft ─submit─▶ pending_approval ─approve─▶ approved ─send─▶ sent
 *     ▲                 │ reject                    │               │
 *     └─────────────────┘                           └──receive──────┴─▶ partially_received ─▶ received
 *   cancel: até o primeiro recebimento · close: encerra o saldo de um pedido recebido em parte
 */

import { ORDER_STATUS, type OrderStatus } from '../purchase.types'

export const ORDER_ACTION = {
  EDIT: 'edit',
  SUBMIT: 'submit',
  APPROVE: 'approve',
  REJECT: 'reject',
  SEND: 'send',
  RECEIVE: 'receive',
  CLOSE: 'close',
  CANCEL: 'cancel',
} as const
export type OrderAction = (typeof ORDER_ACTION)[keyof typeof ORDER_ACTION]

const ALLOWED: Readonly<Record<OrderAction, readonly OrderStatus[]>> = {
  edit: [ORDER_STATUS.DRAFT],
  submit: [ORDER_STATUS.DRAFT],
  approve: [ORDER_STATUS.PENDING_APPROVAL],
  reject: [ORDER_STATUS.PENDING_APPROVAL],
  // Reenviar um pedido já enviado é permitido (fornecedor não recebeu, mudou de canal).
  send: [ORDER_STATUS.APPROVED, ORDER_STATUS.SENT],
  receive: [ORDER_STATUS.APPROVED, ORDER_STATUS.SENT, ORDER_STATUS.PARTIALLY_RECEIVED],
  close: [ORDER_STATUS.PARTIALLY_RECEIVED],
  cancel: [ORDER_STATUS.DRAFT, ORDER_STATUS.PENDING_APPROVAL, ORDER_STATUS.APPROVED, ORDER_STATUS.SENT],
}

export function canPerform(status: OrderStatus, action: OrderAction): boolean {
  return ALLOWED[action].includes(status)
}

export function allowedActions(status: OrderStatus): OrderAction[] {
  return (Object.keys(ALLOWED) as OrderAction[]).filter((action) => canPerform(status, action))
}

/** Depois do `send`, um pedido recebido em parte continua `partially_received`. */
export function statusAfterSend(status: OrderStatus): OrderStatus {
  return status === ORDER_STATUS.PARTIALLY_RECEIVED ? status : ORDER_STATUS.SENT
}

/** Total acima do limite precisa de aprovação. Limite ausente = nunca precisa. */
export function requiresApproval(params: {
  readonly totalCents: bigint
  readonly thresholdCents: bigint | null
}): boolean {
  return params.thresholdCents !== null && params.totalCents > params.thresholdCents
}

/** Atrasado: aberto, com previsão, e a previsão já passou (comparação de data civil `aaaa-mm-dd`). */
export function isOrderLate(params: {
  readonly status: OrderStatus
  readonly expectedAt: string | null
  readonly today: string
}): boolean {
  if (!params.expectedAt) return false
  if (
    params.status !== ORDER_STATUS.APPROVED &&
    params.status !== ORDER_STATUS.SENT &&
    params.status !== ORDER_STATUS.PARTIALLY_RECEIVED
  )
    return false
  return params.expectedAt < params.today
}
