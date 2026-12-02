/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CHARGE_STATUS, PAYMENT_EVENT_TYPE, PAYMENT_METHOD } from '@adatechnology/payment-contracts'
import type { ChargeStatus, PaymentEventType, PaymentMethod } from '@adatechnology/payment-contracts'

export const ASAAS_PROVIDER_NAME = 'asaas'
export const ASAAS_WEBHOOK_TOKEN_HEADER = 'asaas-access-token'
export const ASAAS_API_KEY_HEADER = 'access_token'
export const ASAAS_DEFAULT_USER_AGENT = 'adatechnology-asaas-payment-provider/0.1'

export const ASAAS_ENVIRONMENT = {
  SANDBOX: 'sandbox',
  PRODUCTION: 'production',
} as const
export type AsaasEnvironment = (typeof ASAAS_ENVIRONMENT)[keyof typeof ASAAS_ENVIRONMENT]

export const ASAAS_API_URL: Readonly<Record<AsaasEnvironment, string>> = {
  [ASAAS_ENVIRONMENT.SANDBOX]: 'https://api-sandbox.asaas.com/v3',
  [ASAAS_ENVIRONMENT.PRODUCTION]: 'https://api.asaas.com/v3',
}

/** Prefixo da chave por ambiente: chave de sandbox em produção (ou o contrário) é erro de configuração. */
export const ASAAS_API_KEY_PREFIX: Readonly<Record<AsaasEnvironment, string>> = {
  [ASAAS_ENVIRONMENT.SANDBOX]: '$aact_hmlg_',
  [ASAAS_ENVIRONMENT.PRODUCTION]: '$aact_prod_',
}

/** Brasília não tem horário de verão desde 2019: as datas do Asaas são sempre UTC-3. */
export const ASAAS_UTC_OFFSET_HOURS = -3

/** Separa a referência do host da chave de idempotência dentro do `externalReference`. */
export const ASAAS_REFERENCE_SEPARATOR = '#'

/** Prefixo do id de pagamento; link de pagamento tem id numérico. */
export const ASAAS_PAYMENT_ID_PREFIX = 'pay_'

/** `status` do pagamento no Asaas → estado da cobrança. */
export const ASAAS_CHARGE_STATUS_MAP: Readonly<Record<string, ChargeStatus>> = {
  PENDING: CHARGE_STATUS.PENDING,
  AWAITING_RISK_ANALYSIS: CHARGE_STATUS.PENDING,
  RECEIVED: CHARGE_STATUS.APPROVED,
  CONFIRMED: CHARGE_STATUS.APPROVED,
  RECEIVED_IN_CASH: CHARGE_STATUS.APPROVED,
  REFUND_REQUESTED: CHARGE_STATUS.APPROVED,
  REFUND_IN_PROGRESS: CHARGE_STATUS.APPROVED,
  OVERDUE: CHARGE_STATUS.FAILED,
  REFUNDED: CHARGE_STATUS.REFUNDED,
  CHARGEBACK_REQUESTED: CHARGE_STATUS.CHARGEBACK,
  CHARGEBACK_DISPUTE: CHARGE_STATUS.CHARGEBACK,
  AWAITING_CHARGEBACK_REVERSAL: CHARGE_STATUS.CHARGEBACK,
}

/** Evento do webhook do Asaas → evento do trio. O que não está aqui vira `ignored`. */
export const ASAAS_EVENT_MAP: Readonly<Record<string, PaymentEventType>> = {
  PAYMENT_CREATED: PAYMENT_EVENT_TYPE.PAYMENT_PENDING,
  PAYMENT_AWAITING_RISK_ANALYSIS: PAYMENT_EVENT_TYPE.PAYMENT_PENDING,
  PAYMENT_APPROVED_BY_RISK_ANALYSIS: PAYMENT_EVENT_TYPE.PAYMENT_PENDING,
  PAYMENT_AUTHORIZED: PAYMENT_EVENT_TYPE.PAYMENT_PENDING,
  PAYMENT_CONFIRMED: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
  PAYMENT_RECEIVED: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
  PAYMENT_OVERDUE: PAYMENT_EVENT_TYPE.PAYMENT_OVERDUE,
  PAYMENT_DELETED: PAYMENT_EVENT_TYPE.PAYMENT_FAILED,
  PAYMENT_REPROVED_BY_RISK_ANALYSIS: PAYMENT_EVENT_TYPE.PAYMENT_FAILED,
  PAYMENT_CREDIT_CARD_CAPTURE_REFUSED: PAYMENT_EVENT_TYPE.PAYMENT_FAILED,
  PAYMENT_REFUNDED: PAYMENT_EVENT_TYPE.PAYMENT_REFUNDED,
  PAYMENT_CHARGEBACK_REQUESTED: PAYMENT_EVENT_TYPE.PAYMENT_CHARGEBACK,
  PAYMENT_CHARGEBACK_DISPUTE: PAYMENT_EVENT_TYPE.PAYMENT_CHARGEBACK,
}

/** `billingType` do Asaas → método do trio. `UNDEFINED` (o pagador escolhe) fica sem método. */
export const ASAAS_PAYMENT_METHOD_MAP: Readonly<Record<string, PaymentMethod>> = {
  PIX: PAYMENT_METHOD.PIX,
  BOLETO: PAYMENT_METHOD.BOLETO,
  CREDIT_CARD: PAYMENT_METHOD.CREDIT_CARD,
  DEBIT_CARD: PAYMENT_METHOD.DEBIT_CARD,
}
