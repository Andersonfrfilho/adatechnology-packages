/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cartão digitado no app do host e cartão salvo (token). O número e o CVV passam só em memória, no
 * corpo da chamada ao Asaas; nunca entram em erro, log nem retorno. O token do Asaas fica preso ao
 * cliente que o criou, por isso `CardToken.providerCustomerId` volta junto e é exigido na cobrança.
 *
 * Recusa do cartão (HTTP 400 na criação) vira `CardRefusedError` com o motivo do Asaas sem números.
 * A criação do pagamento procura antes pela referência + chave de idempotência: repetir a chamada
 * depois de um tempo esgotado não cobra duas vezes.
 */

import {
  CARD_BRAND,
  CHARGE_KIND,
  CardRefusedError,
  PAYMENT_METHOD,
  PaymentConfigInvalidError,
  lastFourDigits,
} from '@adatechnology/payment-contracts'
import type {
  CardBrand,
  CardData,
  CardHolderInfo,
  CardPaymentPort,
  CardToken,
  ChargeCardParams,
  ChargeCardResult,
  ChargePayer,
  TokenizeCardParams,
} from '@adatechnology/payment-contracts'
import { z } from 'zod'

import type { ResolvedAsaasConfig } from './asaasConfig'
import { ASAAS_CARD_REQUEST_TIMEOUT_MS, ASAAS_PROVIDER_NAME } from './asaasConstants'
import { findOrCreateCustomer } from './asaasCustomers'
import { AsaasPermanentError, redactProviderText } from './asaasErrors'
import type { AsaasHttpClient } from './asaasHttpClient'
import { chargeBase, encodeExternalReference, toAsaasDate, toReais } from './asaasMappers'
import { assertSameCharge, assertValidChargeParams } from './asaasPaymentCreation'
import { paymentListSchema } from './asaasSchemas'

const MAX_INSTALLMENTS = 21
const MIN_REASON_LENGTH = 8
const REFUSAL_FALLBACK = 'O cartão foi recusado. Confira os dados ou use outro cartão.'

const creditCardSchema = z.object({
  creditCardNumber: z.string().nullish(),
  creditCardBrand: z.string().nullish(),
  creditCardToken: z.string().nullish(),
})

const cardPaymentSchema = z.object({
  id: z.string(),
  status: z.string().nullish(),
  value: z.number().nullish(),
  billingType: z.string().nullish(),
  externalReference: z.string().nullish(),
  customer: z.string().nullish(),
  creditCard: creditCardSchema.nullish(),
})

const tokenizeSchema = z.object({
  creditCardNumber: z.string().nullish(),
  creditCardBrand: z.string().nullish(),
  creditCardToken: z.string().min(1),
})

const BRAND_BY_ASAAS_NAME: Readonly<Record<string, CardBrand>> = {
  VISA: CARD_BRAND.VISA,
  MASTERCARD: CARD_BRAND.MASTERCARD,
  ELO: CARD_BRAND.ELO,
  AMEX: CARD_BRAND.AMEX,
  HIPERCARD: CARD_BRAND.HIPERCARD,
  DINERS: CARD_BRAND.DINERS,
  DISCOVER: CARD_BRAND.DISCOVER,
  JCB: CARD_BRAND.JCB,
}

export function cardBrandOf(asaasBrand: string | null | undefined): CardBrand {
  return BRAND_BY_ASAAS_NAME[(asaasBrand ?? '').toUpperCase()] ?? CARD_BRAND.OTHER
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

function creditCardBody(card: CardData): Record<string, string> {
  return {
    holderName: card.holderName.trim(),
    number: digitsOnly(card.number),
    expiryMonth: String(card.expiryMonth).padStart(2, '0'),
    expiryYear: String(card.expiryYear),
    ccv: card.cvv,
  }
}

function holderBody(holder: CardHolderInfo): Record<string, string> {
  const phone = holder.phone ? digitsOnly(holder.phone) : undefined
  return {
    name: holder.name.trim(),
    email: holder.email.trim(),
    cpfCnpj: digitsOnly(holder.document),
    postalCode: digitsOnly(holder.postalCode),
    addressNumber: holder.addressNumber.trim(),
    ...(phone ? { phone, mobilePhone: phone } : {}),
  }
}

function payerFromHolder(holder: CardHolderInfo, payer: ChargePayer | undefined): ChargePayer {
  return { name: holder.name, email: holder.email, document: holder.document, ...(payer ?? {}) }
}

/** 400 numa chamada de cartão é recusa (banco, antifraude ou dado inválido), não erro do host. */
function asRefusal(error: unknown): never {
  if (error instanceof AsaasPermanentError && error.httpStatus === 400) {
    const reason = error.message.replace(/^Asaas recusou a chamada \(\d+\): /, '')
    // Sem nenhum trecho numérico (cartão em grupos "4000 0000 ...", documento): só o texto do motivo.
    const clean = redactProviderText(reason)
      .replace(/\[digits\]|\[email\]/g, '')
      .replace(/\d[\d\s.-]{3,}\d/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    throw new CardRefusedError(ASAAS_PROVIDER_NAME, clean.length >= MIN_REASON_LENGTH ? clean : REFUSAL_FALLBACK)
  }
  throw error
}

function assertCard(card: CardData): void {
  const number = digitsOnly(card.number)
  if (number.length < 13 || number.length > 19) throw new PaymentConfigInvalidError('número do cartão inválido')
  if (!Number.isInteger(card.expiryMonth) || card.expiryMonth < 1 || card.expiryMonth > 12) {
    throw new PaymentConfigInvalidError('mês de validade inválido')
  }
  if (!/^\d{3,4}$/.test(card.cvv)) throw new PaymentConfigInvalidError('código de segurança inválido')
}

export function createAsaasCardPayments(config: ResolvedAsaasConfig, client: AsaasHttpClient): CardPaymentPort {
  async function tokenizeCard(params: TokenizeCardParams): Promise<CardToken> {
    assertCard(params.card)
    const customer = await findOrCreateCustomer(client, payerFromHolder(params.holder, undefined))
    const result = await client
      .request(
        {
          method: 'POST',
          path: '/creditCard/tokenize',
          body: {
            customer,
            creditCard: creditCardBody(params.card),
            creditCardHolderInfo: holderBody(params.holder),
            remoteIp: params.payerIp,
          },
          isWrite: true,
          timeoutMs: ASAAS_CARD_REQUEST_TIMEOUT_MS,
        },
        tokenizeSchema,
      )
      .catch(asRefusal)
    return {
      provider: ASAAS_PROVIDER_NAME,
      token: result.creditCardToken,
      brand: cardBrandOf(result.creditCardBrand),
      last4: result.creditCardNumber ? lastFourDigits(result.creditCardNumber) : lastFourDigits(params.card.number),
      expiryMonth: params.card.expiryMonth,
      expiryYear: params.card.expiryYear,
      providerCustomerId: customer,
    }
  }

  async function chargeCard(params: ChargeCardParams): Promise<ChargeCardResult> {
    assertValidChargeParams(params)
    const installments = params.installments ?? 1
    if (!Number.isInteger(installments) || installments < 1 || installments > MAX_INSTALLMENTS) {
      throw new PaymentConfigInvalidError('número de parcelas inválido')
    }
    const { source } = params
    if (source.kind === 'card') assertCard(source.card)
    const externalReference = encodeExternalReference(params.reference, params.idempotencyKey)
    const value = toReais(params.amount.cents)

    // Já cobrado com esta chave (tempo esgotado, clique duplo)? Devolve o que existe.
    const found = await client.request(
      { method: 'GET', path: '/payments', query: { externalReference, limit: '1' } },
      paymentListSchema,
    )
    const existing = found.data[0]
    if (existing) {
      assertSameCharge(existing, { value, billingType: 'CREDIT_CARD' })
      return {
        charge: {
          ...chargeBase(existing, {
            kind: CHARGE_KIND.PAYMENT_LINK,
            amount: params.amount,
            reference: params.reference,
          }),
          expiresAt: null,
          paymentMethod: PAYMENT_METHOD.CREDIT_CARD,
        },
        savedCard: null,
      }
    }

    const customer =
      source.kind === 'token' && source.providerCustomerId
        ? source.providerCustomerId
        : await findOrCreateCustomer(
            client,
            source.kind === 'card' ? payerFromHolder(source.holder, params.payer) : params.payer,
          )
    const installmentBody = installments > 1 ? { installmentCount: installments, totalValue: value } : { value }
    const cardBody =
      source.kind === 'card'
        ? { creditCard: creditCardBody(source.card), creditCardHolderInfo: holderBody(source.holder) }
        : { creditCardToken: source.token }

    const payment = await client
      .request(
        {
          method: 'POST',
          path: '/payments',
          body: {
            customer,
            billingType: 'CREDIT_CARD',
            dueDate: toAsaasDate(config.clock.now()),
            description: params.description,
            externalReference,
            remoteIp: params.payerIp,
            ...installmentBody,
            ...cardBody,
          },
          isWrite: true,
          timeoutMs: ASAAS_CARD_REQUEST_TIMEOUT_MS,
        },
        cardPaymentSchema,
      )
      .catch(asRefusal)

    const token = payment.creditCard?.creditCardToken
    const savedCard: CardToken | null =
      params.saveCard && token
        ? {
            provider: ASAAS_PROVIDER_NAME,
            token,
            brand: cardBrandOf(payment.creditCard?.creditCardBrand),
            last4: payment.creditCard?.creditCardNumber
              ? lastFourDigits(payment.creditCard.creditCardNumber)
              : source.kind === 'card'
                ? lastFourDigits(source.card.number)
                : '',
            expiryMonth: source.kind === 'card' ? source.card.expiryMonth : 0,
            expiryYear: source.kind === 'card' ? source.card.expiryYear : 0,
            providerCustomerId: customer,
          }
        : null

    return {
      charge: {
        ...chargeBase(payment, { kind: CHARGE_KIND.PAYMENT_LINK, amount: params.amount, reference: params.reference }),
        expiresAt: null,
        paymentMethod: PAYMENT_METHOD.CREDIT_CARD,
      },
      savedCard,
    }
  }

  return { tokenizeCard, chargeCard }
}
