/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cartão digitado e cartão salvo, contra respostas escritas à mão no formato da API v3.
 */

import { describe, expect, test } from 'bun:test'

import { CardRefusedError, supportsCardPayments } from '@adatechnology/payment-contracts'
import type { ChargeCardParams } from '@adatechnology/payment-contracts'

import { createAsaasPaymentProvider } from './AsaasPaymentProvider'
import type { FetchLike } from './asaasConfig'

const NOW = new Date('2026-12-02T15:00:00Z')
const CARD = { holderName: 'Maria Teste', number: '5162 3060 0000 4242', expiryMonth: 7, expiryYear: 2030, cvv: '123' }
const HOLDER = {
  name: 'Maria Teste',
  email: 'maria@example.com',
  document: '529.982.247-25',
  postalCode: '01310-100',
  addressNumber: '10',
  phone: '00999990000',
}

type Call = { method: string; path: string; body: Record<string, unknown> | undefined; query: URLSearchParams }

function fakeApi(handler: (call: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = []
  const fetcher: FetchLike = async (input, init) => {
    const url = new URL(input)
    const call: Call = {
      method: init?.method ?? 'GET',
      path: url.pathname.replace('/v3', ''),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      query: url.searchParams,
    }
    calls.push(call)
    const result = handler(call)
    return new Response(JSON.stringify(result.body), { status: result.status ?? 200 })
  }
  return { calls, fetcher }
}

function build(fetcher: FetchLike) {
  return createAsaasPaymentProvider({
    apiKey: '$aact_hmlg_000000000000000000000000000000',
    environment: 'sandbox',
    webhookToken: 'token-do-webhook-com-mais-de-32-caracteres',
    fetch: fetcher,
    clock: { now: () => NOW },
  })
}

const BASE: Omit<ChargeCardParams, 'source'> = {
  amount: { cents: 15000, currency: 'BRL' },
  reference: 'reservation:1',
  description: 'Reserva RES-1',
  idempotencyKey: 'card-1',
  payerIp: '203.0.113.9',
}

const CONFIRMED = {
  id: 'pay_9',
  status: 'CONFIRMED',
  value: 150,
  billingType: 'CREDIT_CARD',
  externalReference: 'reservation:1#card-1',
  customer: 'cus_1',
  creditCard: { creditCardNumber: '4242', creditCardBrand: 'MASTERCARD', creditCardToken: 'tok_abc' },
}

function standardApi(overrides: { onPay?: (call: Call) => { status?: number; body: unknown } } = {}) {
  return fakeApi((call) => {
    if (call.method === 'GET' && call.path === '/payments') return { body: { data: [] } }
    if (call.method === 'GET' && call.path === '/customers') return { body: { data: [] } }
    if (call.method === 'POST' && call.path === '/customers') return { body: { id: 'cus_1' } }
    if (call.method === 'POST' && call.path === '/payments') return overrides.onPay?.(call) ?? { body: CONFIRMED }
    if (call.method === 'POST' && call.path === '/creditCard/tokenize') {
      return { body: { creditCardNumber: '4242', creditCardBrand: 'VISA', creditCardToken: 'tok_new' } }
    }
    return { status: 404, body: { errors: [{ code: 'not_found', description: 'nada' }] } }
  })
}

describe('Asaas: cartão digitado e cartão salvo', () => {
  test('o provedor declara a capacidade', () => {
    expect(supportsCardPayments(build(standardApi().fetcher))).toBe(true)
  })

  test('cobra o cartão digitado e devolve o token para salvar', async () => {
    const api = standardApi()
    const result = await build(api.fetcher).chargeCard({
      ...BASE,
      saveCard: true,
      source: { kind: 'card', card: CARD, holder: HOLDER },
    })
    expect(result.charge.status).toBe('approved')
    expect(result.charge.paymentMethod).toBe('credit_card')
    expect(result.savedCard).toEqual({
      provider: 'asaas',
      token: 'tok_abc',
      brand: 'mastercard',
      last4: '4242',
      expiryMonth: 7,
      expiryYear: 2030,
      providerCustomerId: 'cus_1',
    })
    const pay = api.calls.find((call) => call.method === 'POST' && call.path === '/payments')
    expect(pay?.body).toMatchObject({
      customer: 'cus_1',
      billingType: 'CREDIT_CARD',
      value: 150,
      externalReference: 'reservation:1#card-1',
      remoteIp: '203.0.113.9',
      creditCard: { number: '5162306000004242', expiryMonth: '07', expiryYear: '2030', ccv: '123' },
      creditCardHolderInfo: { cpfCnpj: '52998224725', postalCode: '01310100', mobilePhone: '00999990000' },
    })
  })

  test('sem pedir para salvar, não devolve token', async () => {
    const result = await build(standardApi().fetcher).chargeCard({
      ...BASE,
      source: { kind: 'card', card: CARD, holder: HOLDER },
    })
    expect(result.savedCard).toBeNull()
  })

  test('cobra pelo token salvo, no cliente a que o token pertence, sem mandar o cartão', async () => {
    const api = standardApi()
    await build(api.fetcher).chargeCard({
      ...BASE,
      source: { kind: 'token', token: 'tok_abc', providerCustomerId: 'cus_7' },
    })
    const pay = api.calls.find((call) => call.method === 'POST' && call.path === '/payments')
    expect(pay?.body).toMatchObject({ customer: 'cus_7', creditCardToken: 'tok_abc' })
    expect(pay?.body?.creditCard).toBeUndefined()
    expect(api.calls.some((call) => call.path === '/customers')).toBe(false)
  })

  test('a mesma chave não cobra duas vezes', async () => {
    const api = fakeApi((call) => {
      if (call.method === 'GET' && call.path === '/payments') return { body: { data: [CONFIRMED] } }
      return { status: 500, body: {} }
    })
    const result = await build(api.fetcher).chargeCard({
      ...BASE,
      source: { kind: 'card', card: CARD, holder: HOLDER },
    })
    expect(result.charge.id).toBe('pay_9')
    expect(api.calls.filter((call) => call.method === 'POST')).toHaveLength(0)
  })

  test('recusa vira CardRefusedError sem os números do cartão', async () => {
    const api = standardApi({
      onPay: () => ({
        status: 400,
        body: {
          errors: [
            { code: 'invalid_creditCard', description: 'Transação não autorizada para o cartão 5162 3060 0000 4242.' },
          ],
        },
      }),
    })
    const error = await build(api.fetcher)
      .chargeCard({ ...BASE, source: { kind: 'card', card: CARD, holder: HOLDER } })
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(CardRefusedError)
    expect((error as CardRefusedError).statusCode).toBe(402)
    expect((error as CardRefusedError).buyerMessage).toContain('Transação não autorizada')
    expect(JSON.stringify(error)).not.toContain('4242')
    expect((error as Error).message).not.toContain('4242')
  })

  test('parcelado manda installmentCount e totalValue', async () => {
    const api = standardApi()
    await build(api.fetcher).chargeCard({
      ...BASE,
      installments: 3,
      source: { kind: 'card', card: CARD, holder: HOLDER },
    })
    const pay = api.calls.find((call) => call.method === 'POST' && call.path === '/payments')
    expect(pay?.body).toMatchObject({ installmentCount: 3, totalValue: 150 })
    expect(pay?.body?.value).toBeUndefined()
  })

  test('tokeniza sem cobrar', async () => {
    const api = standardApi()
    const token = await build(api.fetcher).tokenizeCard({ card: CARD, holder: HOLDER, payerIp: '203.0.113.9' })
    expect(token).toMatchObject({ token: 'tok_new', brand: 'visa', last4: '4242', providerCustomerId: 'cus_1' })
    expect(api.calls.some((call) => call.method === 'POST' && call.path === '/payments')).toBe(false)
  })

  test('cartão com número inválido nem chama o Asaas', async () => {
    const api = standardApi()
    await expect(
      build(api.fetcher).chargeCard({
        ...BASE,
        source: { kind: 'card', card: { ...CARD, number: '123' }, holder: HOLDER },
      }),
    ).rejects.toThrow('número do cartão inválido')
    expect(api.calls).toHaveLength(0)
  })
})
