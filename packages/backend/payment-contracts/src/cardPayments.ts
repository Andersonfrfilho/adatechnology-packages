/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cartão digitado no app do host e cartão salvo. Capacidade opcional do provedor de cobrança avulsa:
 * o host pergunta com `supportsCardPayments(provider)`.
 *
 * O número do cartão passa por aqui só em memória, na chamada ao provedor, e nunca é guardado. O que
 * se guarda para a próxima compra é o token que o provedor devolve, com a bandeira e os 4 últimos
 * dígitos para mostrar à pessoa (`CardToken`). O token só cobra pela conta de quem o emitiu.
 */

import type { Charge, ChargePayer } from './charges'
import type { Money } from './payment.types'

/** Bandeiras que o contrato nomeia; a desconhecida vira `other`. */
export const CARD_BRAND = {
  VISA: 'visa',
  MASTERCARD: 'mastercard',
  ELO: 'elo',
  AMEX: 'amex',
  HIPERCARD: 'hipercard',
  DINERS: 'diners',
  DISCOVER: 'discover',
  JCB: 'jcb',
  OTHER: 'other',
} as const
export type CardBrand = (typeof CARD_BRAND)[keyof typeof CARD_BRAND]
export const CARD_BRAND_VALUES = Object.values(CARD_BRAND) as [CardBrand, ...CardBrand[]]

/** Cartão como a pessoa digitou. Vive só durante a chamada. */
export type CardData = {
  readonly holderName: string
  /** Só dígitos. */
  readonly number: string
  /** 1 a 12. */
  readonly expiryMonth: number
  /** Quatro dígitos. */
  readonly expiryYear: number
  readonly cvv: string
}

/** Dados do titular que o antifraude do provedor pede junto com o cartão. */
export type CardHolderInfo = {
  readonly name: string
  readonly email: string
  /** CPF ou CNPJ, só dígitos. */
  readonly document: string
  /** CEP, só dígitos. */
  readonly postalCode: string
  readonly addressNumber: string
  /** Telefone com DDD, só dígitos, sem o 55. */
  readonly phone?: string | undefined
}

/** O que fica guardado de um cartão: nunca o número nem o CVV. */
export type CardToken = {
  readonly provider: string
  readonly token: string
  readonly brand: CardBrand
  /** Quatro últimos dígitos. */
  readonly last4: string
  readonly expiryMonth: number
  readonly expiryYear: number
  /** Cliente do provedor a que o token está preso (o Asaas exige o mesmo cliente para cobrar). */
  readonly providerCustomerId: string | null
}

export type TokenizeCardParams = {
  readonly card: CardData
  readonly holder: CardHolderInfo
  /** IP de quem compra, nunca o do servidor. */
  readonly payerIp: string
}

/**
 * Com que cartão cobrar: digitado agora (o servidor repassa ao provedor) ou um token, que pode ser
 * de um cartão salvo antes ou gerado no navegador pelo script do provedor (o número nem chega ao
 * servidor). Os dois caminhos cabem no mesmo contrato para o host trocar de provedor sem mudar a tela.
 */
export type CardSource =
  | { readonly kind: 'card'; readonly card: CardData; readonly holder: CardHolderInfo }
  | { readonly kind: 'token'; readonly token: string; readonly providerCustomerId: string | null }

export type ChargeCardParams = {
  readonly amount: Money
  /** Id do pedido no host; volta no webhook. */
  readonly reference: string
  readonly description: string
  /** A mesma chave não cobra duas vezes: o provedor procura o pagamento antes de criar. */
  readonly idempotencyKey: string
  readonly source: CardSource
  readonly payerIp: string
  readonly payer?: ChargePayer | undefined
  /** Parcelas (1 = à vista). */
  readonly installments?: number | undefined
  /**
   * Com o cartão digitado, pede ao provedor que devolva também o token para salvar
   * (`ChargeCardResult.savedCard`). O provedor que não devolve token na cobrança tokeniza à parte.
   */
  readonly saveCard?: boolean | undefined
}

export type ChargeCardResult = {
  /** `approved` ou `pending` (em análise); recusa vira `CardRefusedError`. */
  readonly charge: Charge
  readonly savedCard: CardToken | null
}

export interface CardPaymentPort {
  tokenizeCard(params: TokenizeCardParams): Promise<CardToken>
  chargeCard(params: ChargeCardParams): Promise<ChargeCardResult>
}

/** O provedor cobra cartão digitado no app e cartão salvo? */
export function supportsCardPayments<T extends object>(provider: T): provider is T & CardPaymentPort {
  const candidate = provider as Partial<CardPaymentPort>
  return typeof candidate.tokenizeCard === 'function' && typeof candidate.chargeCard === 'function'
}

/** Últimos 4 dígitos, para quem guarda o resumo do cartão. */
export function lastFourDigits(number: string): string {
  return number.replace(/\D/g, '').slice(-4)
}

/**
 * Cartão salvo quando o cartão é digitado no navegador, no elemento do provedor (o número nunca chega
 * ao host, como na Stripe). Capacidade opcional: o host pergunta com `supportsEmbeddedSavedCards`.
 *
 * Salvar: antes de confirmar, o host pede `prepareCardSaving` (prende a cobrança a um cliente do
 * provedor e marca para guardar o meio de pagamento); depois do pagamento aprovado, `savedCardOf`
 * devolve o token com bandeira e final, só se aquela cobrança foi marcada.
 * Pagar com o salvo: `payWithSavedCard` confirma a mesma cobrança com o token. Se o banco pedir
 * autenticação (3DS), a cobrança volta pendente com `embedded.clientSecret` e `requiresAction`, e o
 * navegador conclui com o script do provedor.
 */
export type PrepareCardSavingParams = {
  /** Id da cobrança `embedded` ainda em aberto. */
  readonly chargeId: string
  /** Cliente do provedor de um cartão já salvo da mesma pessoa; `null` cria um novo. */
  readonly providerCustomerId: string | null
  /** Referência opaca de quem guarda (nunca dado pessoal); volta em `savedCardOf`. */
  readonly ownerRef: string
}

export type PayWithSavedCardParams = {
  readonly chargeId: string
  readonly token: string
  readonly providerCustomerId: string | null
}

export type PayWithSavedCardResult = {
  readonly charge: Charge
  /** O banco pediu autenticação: o navegador conclui com `charge.embedded.clientSecret`. */
  readonly requiresAction: boolean
}

export type EmbeddedSavedCard = {
  readonly card: CardToken
  /** O `ownerRef` passado em `prepareCardSaving`. */
  readonly ownerRef: string
}

export interface EmbeddedSavedCardPort {
  prepareCardSaving(params: PrepareCardSavingParams): Promise<{ readonly providerCustomerId: string }>
  /** `null` quando a cobrança não foi marcada para guardar ou ainda não foi paga. */
  savedCardOf(params: { readonly chargeId: string }): Promise<EmbeddedSavedCard | null>
  payWithSavedCard(params: PayWithSavedCardParams): Promise<PayWithSavedCardResult>
  /** Desliga o token na conta do provedor (a pessoa removeu o cartão). */
  forgetSavedCard(params: { readonly token: string }): Promise<void>
}

export function supportsEmbeddedSavedCards<T extends object>(provider: T): provider is T & EmbeddedSavedCardPort {
  const candidate = provider as Partial<EmbeddedSavedCardPort>
  return (
    typeof candidate.prepareCardSaving === 'function' &&
    typeof candidate.savedCardOf === 'function' &&
    typeof candidate.payWithSavedCard === 'function' &&
    typeof candidate.forgetSavedCard === 'function'
  )
}
