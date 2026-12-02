/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Erro da API do Asaas, já classificado: `isTemporary` diz à fila se vale tentar de novo. A mensagem
 * leva só o status e os códigos do Asaas; nunca a chave, o corpo enviado nem dado do pagador.
 */

import { PAYMENT_ERROR_CODE, PaymentError } from '@adatechnology/payment-contracts'

import { ASAAS_PROVIDER_NAME } from './asaasConstants'

const LONG_DIGITS = /\d{6,}/g
const EMAIL = /[^\s@]+@[^\s@]+/g

/** A descrição do Asaas pode repetir o que enviamos (CPF, e-mail): tira antes de virar mensagem. */
export function redactProviderText(value: string): string {
  return value.replace(EMAIL, '[email]').replace(LONG_DIGITS, '[digits]').slice(0, 200)
}

export class AsaasApiError extends PaymentError {
  constructor(
    readonly httpStatus: number,
    readonly isTemporary: boolean,
    readonly providerCodes: readonly string[],
    summary: string,
  ) {
    super(
      `Asaas recusou a chamada (${httpStatus}): ${summary}`,
      httpStatus === 401 || httpStatus === 403
        ? PAYMENT_ERROR_CODE.PROVIDER_NOT_CONFIGURED
        : PAYMENT_ERROR_CODE.CONFIG_INVALID,
      { provider: ASAAS_PROVIDER_NAME, httpStatus, isTemporary, providerCodes },
    )
  }
}

/** Rede, 429 e 5xx: o mesmo pedido pode dar certo depois. */
export class AsaasTemporaryError extends AsaasApiError {
  constructor(httpStatus: number, providerCodes: readonly string[], summary: string) {
    super(httpStatus, true, providerCodes, summary)
  }
}

/** Pedido que não vai melhorar sozinho (chave errada, dado inválido, regra do Asaas). */
export class AsaasPermanentError extends AsaasApiError {
  constructor(httpStatus: number, providerCodes: readonly string[], summary: string) {
    super(httpStatus, false, providerCodes, summary)
  }
}

export function isTemporaryStatus(httpStatus: number): boolean {
  return httpStatus === 408 || httpStatus === 429 || httpStatus >= 500
}
