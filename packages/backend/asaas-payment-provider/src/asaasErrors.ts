/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Erro da API do Asaas, já classificado. A mensagem leva só o status e as descrições do Asaas,
 * mascaradas; nunca a chave, o corpo enviado nem dado do pagador.
 * - `AsaasTemporaryError`: nada foi executado e o mesmo pedido pode dar certo depois (`isTemporary`).
 * - `AsaasOutcomeUnknownError`: escrita sem resposta confiável; pode ter sido executada. Não é temporário.
 * - `AsaasPermanentError`: o pedido não vai melhorar sozinho.
 */

import { PAYMENT_ERROR_CODE, PaymentError } from '@adatechnology/payment-contracts'
import type { PaymentErrorCode } from '@adatechnology/payment-contracts'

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
    code: PaymentErrorCode,
  ) {
    super(`Asaas recusou a chamada (${httpStatus}): ${summary}`, code, {
      provider: ASAAS_PROVIDER_NAME,
      httpStatus,
      isTemporary,
      providerCodes,
    })
  }
}

export class AsaasTemporaryError extends AsaasApiError {
  constructor(httpStatus: number, providerCodes: readonly string[], summary: string) {
    super(httpStatus, true, providerCodes, summary, PAYMENT_ERROR_CODE.PROVIDER_UNAVAILABLE)
  }
}

export class AsaasOutcomeUnknownError extends AsaasApiError {
  constructor(httpStatus: number, providerCodes: readonly string[], summary: string) {
    super(httpStatus, false, providerCodes, summary, PAYMENT_ERROR_CODE.OUTCOME_UNKNOWN)
  }
}

export class AsaasPermanentError extends AsaasApiError {
  constructor(httpStatus: number, providerCodes: readonly string[], summary: string) {
    super(
      httpStatus,
      false,
      providerCodes,
      summary,
      httpStatus === 401 || httpStatus === 403
        ? PAYMENT_ERROR_CODE.PROVIDER_NOT_CONFIGURED
        : PAYMENT_ERROR_CODE.CONFIG_INVALID,
    )
  }
}

export function isTemporaryStatus(httpStatus: number): boolean {
  return httpStatus === 408 || httpStatus === 429 || httpStatus >= 500
}
