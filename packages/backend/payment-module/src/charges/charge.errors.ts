/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Erros próprios das cobranças avulsas. Têm a mesma forma de `PaymentError` (`statusCode`, `code`,
 * `message`), que é o que o filtro do `module-http` reconhece; o código novo não precisa mexer nos
 * contracts.
 */

export const CHARGE_ERROR_CODE = {
  VALIDATION: 'PAYMENT_CHARGE_VALIDATION',
  NOT_FOUND: 'PAYMENT_CHARGE_NOT_FOUND',
  INVALID_STATE: 'PAYMENT_CHARGE_INVALID_STATE',
  REFUND_NOT_FOUND: 'PAYMENT_REFUND_NOT_FOUND',
  REFUND_INVALID: 'PAYMENT_REFUND_INVALID',
  REFUND_SAME_ACTOR: 'PAYMENT_REFUND_SAME_ACTOR',
  REFUND_CONFLICT: 'PAYMENT_REFUND_CONFLICT',
  WEBHOOK_EVENT_NOT_FOUND: 'PAYMENT_WEBHOOK_EVENT_NOT_FOUND',
  LOCK_TIMEOUT: 'PAYMENT_LOCK_TIMEOUT',
} as const
export type ChargeErrorCode = (typeof CHARGE_ERROR_CODE)[keyof typeof CHARGE_ERROR_CODE]

const STATUS_BY_CODE: Readonly<Record<ChargeErrorCode, number>> = {
  [CHARGE_ERROR_CODE.VALIDATION]: 400,
  [CHARGE_ERROR_CODE.NOT_FOUND]: 404,
  [CHARGE_ERROR_CODE.INVALID_STATE]: 409,
  [CHARGE_ERROR_CODE.REFUND_NOT_FOUND]: 404,
  [CHARGE_ERROR_CODE.REFUND_INVALID]: 422,
  [CHARGE_ERROR_CODE.REFUND_SAME_ACTOR]: 403,
  [CHARGE_ERROR_CODE.REFUND_CONFLICT]: 409,
  [CHARGE_ERROR_CODE.WEBHOOK_EVENT_NOT_FOUND]: 404,
  [CHARGE_ERROR_CODE.LOCK_TIMEOUT]: 503,
}

export class ChargeError extends Error {
  readonly statusCode: number

  constructor(
    message: string,
    readonly code: ChargeErrorCode,
    readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(message)
    this.name = new.target.name
    this.statusCode = STATUS_BY_CODE[code]
  }
}

export class ChargeValidationError extends ChargeError {
  constructor(reason: string) {
    super(`Cobrança inválida: ${reason}`, CHARGE_ERROR_CODE.VALIDATION)
  }
}

export class ChargeNotFoundError extends ChargeError {
  constructor(id: string) {
    super('Cobrança não encontrada.', CHARGE_ERROR_CODE.NOT_FOUND, { id })
  }
}

export class ChargeInvalidStateError extends ChargeError {
  constructor(params: { readonly id: string; readonly status: string; readonly operation: string }) {
    super(`Não dá para ${params.operation} uma cobrança "${params.status}".`, CHARGE_ERROR_CODE.INVALID_STATE, params)
  }
}

export class RefundNotFoundError extends ChargeError {
  constructor(id: string) {
    super('Estorno não encontrado.', CHARGE_ERROR_CODE.REFUND_NOT_FOUND, { id })
  }
}

export class RefundInvalidError extends ChargeError {
  constructor(reason: string) {
    super(`Estorno inválido: ${reason}`, CHARGE_ERROR_CODE.REFUND_INVALID)
  }
}

/** Quem propôs não aprova o próprio estorno. A permissão de aprovar é do host; o módulo só confere a dupla. */
export class RefundSameActorError extends ChargeError {
  constructor() {
    super('Quem propôs o estorno não pode aprová-lo.', CHARGE_ERROR_CODE.REFUND_SAME_ACTOR)
  }
}

export class WebhookEventNotFoundError extends ChargeError {
  constructor(id: string) {
    super('Aviso do provedor não encontrado.', CHARGE_ERROR_CODE.WEBHOOK_EVENT_NOT_FOUND, { id })
  }
}

export class RefundConflictError extends ChargeError {
  constructor() {
    super('A chave de idempotência do estorno já foi usada com outros dados.', CHARGE_ERROR_CODE.REFUND_CONFLICT)
  }
}

/** Outra operação na mesma cobrança demorou demais: nada foi feito, o host pode repetir. */
export class ChargeLockTimeoutError extends ChargeError {
  constructor(key: string) {
    super(
      'Outra operação está em andamento nesta cobrança; tente de novo em instantes.',
      CHARGE_ERROR_CODE.LOCK_TIMEOUT,
      { key },
    )
  }
}
