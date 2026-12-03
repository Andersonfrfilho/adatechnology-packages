/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O que as cobranças avulsas precisam do banco, como porta. Duas implementações: `DrizzleChargeStore`
 * e `createInMemoryChargeStore` (em `./testing`). Toda regra de concorrência mora aqui: o módulo
 * confia que `transitionCharge` e `transitionRefund` são atômicos.
 */

import type { ChargeStatus, PaymentMethod } from '@adatechnology/payment-contracts'

import type { RefundRecordStatus, WebhookEventStatus } from './charge.constant'
import type {
  NewCharge,
  NewRefund,
  NewWebhookEvent,
  StoredCharge,
  StoredRefund,
  StoredWebhookEvent,
} from './charge.types'

export type Inserted<T> = { readonly row: T; readonly created: boolean }

export type TransitionChargeParams = {
  readonly id: string
  readonly to: ChargeStatus
  readonly reason?: string | undefined
  readonly providerPaymentId?: string | undefined
  readonly paymentMethod?: PaymentMethod | undefined
  readonly at: Date
  /** Marca este aviso como `applied` na MESMA transação: a mudança e o "já tratei" nascem juntos. */
  readonly webhookEventId?: string | undefined
}

export type TransitionChargeResult = {
  readonly charge: StoredCharge
  readonly previousStatus: ChargeStatus
  /** Falso quando o status não avança (repetido, atrasado): nada foi gravado além de dados soltos. */
  readonly changed: boolean
}

export type TransitionRefundParams = {
  readonly id: string
  readonly from: readonly RefundRecordStatus[]
  readonly to: RefundRecordStatus
  readonly approvedBy?: string | undefined
  readonly providerRefundId?: string | undefined
  readonly lastError?: string | null | undefined
  readonly lastErrorCode?: string | null | undefined
  readonly at: Date
}

export type CompleteRefundResult = {
  readonly refund: StoredRefund
  readonly charge: StoredCharge
  /** A cobrança virou `refunded` (devolução total). */
  readonly chargeRefunded: boolean
  readonly previousChargeStatus: ChargeStatus
}

export type FindChargeForEventParams = {
  readonly tenantKey: string
  readonly provider: string
  readonly providerObjectId: string | null
  readonly transactionId: string | null
  readonly reference: string | null
}

export type ListWebhookEventsParams = {
  readonly statuses: readonly WebhookEventStatus[]
  /** Só os recebidos antes disto (recuperação de aviso que ficou sem job). */
  readonly receivedBefore?: Date | undefined
  readonly tenantKey?: string | undefined
  /** Inclui também os `applied` sem gancho concluído (o host falhou depois da mudança), pelo mesmo corte de data. */
  readonly includeHookPending?: boolean | undefined
  readonly limit: number
}

export interface ChargeStore {
  /**
   * Roda `work` enquanto nenhuma outra chamada com a mesma chave roda (advisory lock no Postgres).
   * É o que torna o "procurar e depois criar" do provedor seguro. `work` usa o próprio store.
   */
  serialize<T>(key: string, work: () => Promise<T>): Promise<T>

  findChargeById(id: string): Promise<StoredCharge | undefined>
  findChargeByKey(params: {
    readonly tenantKey: string
    readonly idempotencyKey: string
  }): Promise<StoredCharge | undefined>
  listChargesByReference(params: {
    readonly tenantKey: string
    readonly reference: string
  }): Promise<readonly StoredCharge[]>
  /** Grava; se a chave já existe, devolve a existente com `created: false`. */
  insertCharge(charge: NewCharge): Promise<Inserted<StoredCharge>>
  /** Avança o status (só para cima) com a linha travada; ver `chargeStatus.ts`. */
  transitionCharge(params: TransitionChargeParams): Promise<TransitionChargeResult>
  /** A cobrança a que o aviso se refere: pelo id do provedor, ou pela referência quando só há uma aberta. */
  findChargeForEvent(params: FindChargeForEventParams): Promise<StoredCharge | undefined>

  insertRefund(refund: NewRefund): Promise<Inserted<StoredRefund>>
  findRefundById(id: string): Promise<StoredRefund | undefined>
  findRefundByKey(params: {
    readonly tenantKey: string
    readonly idempotencyKey: string
  }): Promise<StoredRefund | undefined>
  listRefunds(chargeId: string): Promise<readonly StoredRefund[]>
  /** Soma dos estornos que ainda ocupam valor (proposto, aprovado, enviado, desconhecido). */
  sumHeldRefundCents(chargeId: string): Promise<number>
  /** Muda o estado só se o atual estiver em `from`; `undefined` quando outro chegou antes. */
  transitionRefund(params: TransitionRefundParams): Promise<StoredRefund | undefined>
  /**
   * Estorno enviado: marca `sent`, soma na cobrança e, se devolveu tudo, vira `refunded` — numa transação.
   * Recusa (erro) o que passaria do valor da cobrança; cobrança já `refunded` por aviso não soma de novo.
   */
  completeRefund(params: {
    readonly id: string
    readonly providerRefundId: string | null
    readonly at: Date
  }): Promise<CompleteRefundResult | undefined>

  insertWebhookEvent(event: NewWebhookEvent): Promise<Inserted<StoredWebhookEvent>>
  findWebhookEvent(id: string): Promise<StoredWebhookEvent | undefined>
  listWebhookEvents(params: ListWebhookEventsParams): Promise<readonly StoredWebhookEvent[]>
  /** Registra a tentativa de processar: soma `attempts` e grava estado e erro. */
  markWebhookEvent(params: {
    readonly id: string
    readonly status: WebhookEventStatus
    readonly chargeId?: string | undefined
    readonly lastError?: string | null | undefined
    readonly at: Date
  }): Promise<void>
  markWebhookEventHooked(params: { readonly id: string; readonly at: Date }): Promise<void>
}
