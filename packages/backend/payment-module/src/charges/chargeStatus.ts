/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O status da cobrança só avança. Webhook chega fora de ordem e repetido: aprovada nunca volta a
 * pendente, e um "falhou" atrasado não derruba um pagamento que já caiu.
 */

import { CHARGE_STATUS, PAYMENT_EVENT_TYPE } from '@adatechnology/payment-contracts'
import type { ChargeStatus, PaymentEventType } from '@adatechnology/payment-contracts'

// `failed` fica abaixo de `approved`: pagamento que cai depois de a cobrança expirar vale mais que a expiração.
const RANK: Readonly<Record<ChargeStatus, number>> = {
  [CHARGE_STATUS.PENDING]: 0,
  [CHARGE_STATUS.AUTHORIZED]: 1,
  [CHARGE_STATUS.FAILED]: 2,
  [CHARGE_STATUS.APPROVED]: 3,
  [CHARGE_STATUS.REFUNDED]: 4,
  [CHARGE_STATUS.CHARGEBACK]: 5,
}

export function canAdvanceChargeStatus(from: ChargeStatus, to: ChargeStatus): boolean {
  return RANK[to] > RANK[from]
}

const STATUS_BY_EVENT: Readonly<Partial<Record<PaymentEventType, ChargeStatus>>> = {
  [PAYMENT_EVENT_TYPE.PAYMENT_PENDING]: CHARGE_STATUS.PENDING,
  [PAYMENT_EVENT_TYPE.PAYMENT_AUTHORIZED]: CHARGE_STATUS.AUTHORIZED,
  [PAYMENT_EVENT_TYPE.PAYMENT_APPROVED]: CHARGE_STATUS.APPROVED,
  [PAYMENT_EVENT_TYPE.PAYMENT_FAILED]: CHARGE_STATUS.FAILED,
  [PAYMENT_EVENT_TYPE.PAYMENT_REFUNDED]: CHARGE_STATUS.REFUNDED,
  [PAYMENT_EVENT_TYPE.PAYMENT_CHARGEBACK]: CHARGE_STATUS.CHARGEBACK,
}

/** O status que o evento pede; `undefined` para evento que não mexe em cobrança (atraso, assinatura, ignorado). */
export function chargeStatusForEvent(type: string): ChargeStatus | undefined {
  return STATUS_BY_EVENT[type as PaymentEventType]
}
