/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Respostas no formato da API v3 do Asaas, escritas à mão: nenhum teste fala com o Asaas.
 */

import { describe, expect, test } from 'bun:test'

import {
  PaymentChargeConflictError,
  PaymentConfigInvalidError,
  PaymentWebhookInvalidError,
  PaymentWebhookUnauthorizedError,
  isTemporaryPaymentError,
  supportsCharges,
  supportsPreAuthorization,
  supportsRefunds,
} from '@adatechnology/payment-contracts'
import type { CreateChargeParams } from '@adatechnology/payment-contracts'

import { createAsaasPaymentProvider } from './AsaasPaymentProvider'
import type { FetchLike } from './asaasConfig'
import { AsaasOutcomeUnknownError, AsaasPermanentError, AsaasTemporaryError } from './asaasErrors'
import { chargeStatusOf } from './asaasMappers'

const API_KEY = '$aact_hmlg_000000000000000000000000000000'
const WEBHOOK_TOKEN = 'token-do-webhook-com-mais-de-32-caracteres'
const NOW = new Date('2026-12-02T15:00:00Z')

type Call = {
  url: URL
  method: string
  headers: Record<string, string>
  body: unknown
  signal?: AbortSignal | null | undefined
}
type Handler = (call: Call) => { status?: number; body: unknown } | undefined

function fakeApi(handlers: Record<string, Handler | { status?: number; body: unknown }>) {
  const calls: Call[] = []
  const fetcher: FetchLike = async (input, init) => {
    const url = new URL(input)
    const method = init?.method ?? 'GET'
    const call: Call = {
      url,
      method,
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      signal: init?.signal,
    }
    calls.push(call)
    const handler = handlers[`${method} ${url.pathname.replace('/v3', '')}`]
    const result = typeof handler === 'function' ? handler(call) : handler
    if (!result)
      return new Response(JSON.stringify({ errors: [{ code: 'not_found', description: 'nada' }] }), { status: 404 })
    return new Response(JSON.stringify(result.body), { status: result.status ?? 200 })
  }
  return { calls, fetcher }
}

function build(fetcher: FetchLike, overrides: { webhookToken?: string } = {}) {
  return createAsaasPaymentProvider({
    apiKey: API_KEY,
    environment: 'sandbox',
    webhookToken: overrides.webhookToken ?? WEBHOOK_TOKEN,
    fetch: fetcher,
    clock: { now: () => NOW },
  })
}

const EMPTY_LIST = { body: { data: [] } }
const CUSTOMER = { body: { id: 'cus_1' } }
const PAYMENT = {
  id: 'pay_1',
  status: 'PENDING',
  value: 57.9,
  billingType: 'PIX',
  externalReference: 'order-1#order-1-pix',
  invoiceUrl: 'https://sandbox.asaas.com/i/1',
  bankSlipUrl: 'https://sandbox.asaas.com/b/1',
  dueDate: '2026-12-03',
}

const CHARGE: CreateChargeParams = {
  kind: 'pix',
  amount: { cents: 5790, currency: 'BRL' },
  reference: 'order-1',
  description: 'Pedido #1',
  idempotencyKey: 'order-1-pix',
  expiresAt: new Date('2026-12-03T02:00:00Z'),
  payer: { name: 'Maria da Silva', document: '529.982.247-25' },
}

const pixRoutes = () => ({
  'GET /customers': EMPTY_LIST,
  'POST /customers': CUSTOMER,
  'GET /payments': EMPTY_LIST,
  'POST /payments': { body: PAYMENT },
  'GET /payments/pay_1/pixQrCode': {
    body: { encodedImage: 'iVBOR', payload: '000201pix', expirationDate: '2026-12-02 23:59:59' },
  },
})

describe('configuração', () => {
  const base = { webhookToken: WEBHOOK_TOKEN, fetch: fakeApi({}).fetcher }

  test('chave de produção no sandbox é recusada sem repetir a chave', () => {
    const wrongKey = '$aact_prod_segredo-que-nao-pode-vazar'
    try {
      createAsaasPaymentProvider({ ...base, apiKey: wrongKey, environment: 'sandbox' })
      throw new Error('deveria falhar')
    } catch (error) {
      expect(error).toBeInstanceOf(PaymentConfigInvalidError)
      expect(String((error as Error).message)).not.toContain('segredo-que-nao-pode-vazar')
    }
  })

  test('chave de sandbox em produção é recusada', () => {
    expect(() => createAsaasPaymentProvider({ ...base, apiKey: API_KEY, environment: 'production' })).toThrow(
      PaymentConfigInvalidError,
    )
  })

  test('chave vazia é recusada', () => {
    expect(() => createAsaasPaymentProvider({ ...base, apiKey: ' ', environment: 'sandbox' })).toThrow(
      PaymentConfigInvalidError,
    )
  })

  test('capacidades e isConfigured', () => {
    const provider = build(fakeApi({}).fetcher)
    expect(supportsCharges(provider)).toBe(true)
    expect(supportsRefunds(provider)).toBe(true)
    expect(supportsPreAuthorization(provider)).toBe(true)
    expect(provider.chargeKinds).toEqual(['pix', 'boleto', 'payment_link'])
    expect(provider.isConfigured()).toBe(true)
    expect(build(fakeApi({}).fetcher, { webhookToken: '' }).isConfigured()).toBe(false)
  })
})

describe('Pix', () => {
  test('cria cliente, cobrança e devolve QR e copia-e-cola', async () => {
    const api = fakeApi(pixRoutes())
    const charge = await build(api.fetcher).createCharge(CHARGE)

    expect(charge).toMatchObject({
      provider: 'asaas',
      id: 'pay_1',
      kind: 'pix',
      status: 'pending',
      reference: 'order-1',
      amount: { cents: 5790, currency: 'BRL' },
      pix: { copyPaste: '000201pix', qrCodeBase64: 'iVBOR', ticketUrl: 'https://sandbox.asaas.com/i/1' },
    })
    const creation = api.calls.find((call) => call.method === 'POST' && call.url.pathname.endsWith('/payments'))
    expect(creation?.body).toMatchObject({
      customer: 'cus_1',
      billingType: 'PIX',
      value: 57.9,
      dueDate: '2026-12-02',
      externalReference: 'order-1#order-1-pix',
    })
    expect(creation?.url.origin).toBe('https://api-sandbox.asaas.com')
    expect(creation?.headers['access_token']).toBe(API_KEY)
    expect(creation?.headers['User-Agent']).toContain('asaas-payment-provider')
    expect(
      api.calls.find((call) => call.url.pathname.endsWith('/customers') && call.method === 'POST')?.body,
    ).toMatchObject({
      cpfCnpj: '52998224725',
    })
  })

  test('reaproveita o cliente que já existe pelo CPF', async () => {
    const api = fakeApi({ ...pixRoutes(), 'GET /customers': { body: { data: [{ id: 'cus_9' }] } } })
    await build(api.fetcher).createCharge(CHARGE)
    expect(api.calls.some((call) => call.method === 'POST' && call.url.pathname.endsWith('/customers'))).toBe(false)
    const lookup = api.calls.find((call) => call.url.pathname.endsWith('/customers'))
    expect(lookup?.url.searchParams.get('cpfCnpj')).toBe('52998224725')
    const creation = api.calls.find((call) => call.method === 'POST' && call.url.pathname.endsWith('/payments'))
    expect((creation?.body as { customer: string }).customer).toBe('cus_9')
  })

  test('repetir a chamada não cria segunda cobrança', async () => {
    const api = fakeApi({ ...pixRoutes(), 'GET /payments': { body: { data: [PAYMENT] } } })
    const charge = await build(api.fetcher).createCharge(CHARGE)
    expect(charge.id).toBe('pay_1')
    expect(api.calls.some((call) => call.method === 'POST' && call.url.pathname.endsWith('/payments'))).toBe(false)
    const lookup = api.calls.find((call) => call.method === 'GET' && call.url.pathname.endsWith('/payments'))
    expect(lookup?.url.searchParams.get('externalReference')).toBe('order-1#order-1-pix')
  })

  test('valor inválido, vencimento no passado e chave com # são recusados antes de chamar a API', async () => {
    const api = fakeApi(pixRoutes())
    const provider = build(api.fetcher)
    await expect(provider.createCharge({ ...CHARGE, amount: { cents: 0, currency: 'BRL' } })).rejects.toBeInstanceOf(
      PaymentConfigInvalidError,
    )
    await expect(provider.createCharge({ ...CHARGE, idempotencyKey: 'a#b' })).rejects.toBeInstanceOf(
      PaymentConfigInvalidError,
    )
    await expect(
      provider.createCharge({ ...CHARGE, expiresAt: new Date('2026-12-01T12:00:00Z') }),
    ).rejects.toBeInstanceOf(PaymentConfigInvalidError)
    expect(api.calls.filter((call) => call.method === 'POST')).toHaveLength(0)
  })
})

describe('erros da API', () => {
  const failingWith = (status: number) =>
    fakeApi({
      ...pixRoutes(),
      'POST /customers': {
        status,
        body: { errors: [{ code: 'invalid_object', description: 'CPF 52998224725 maria@x.com inválido' }] },
      },
    })

  test('400 é permanente e a mensagem não leva a chave nem o pagador', async () => {
    const error = await build(failingWith(400).fetcher)
      .createCharge(CHARGE)
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AsaasPermanentError)
    const asaasError = error as AsaasPermanentError
    expect(asaasError.isTemporary).toBe(false)
    expect(asaasError.providerCodes).toEqual(['invalid_object'])
    expect(asaasError.message).not.toContain(API_KEY)
    expect(asaasError.message).not.toContain('52998224725')
    expect(asaasError.message).not.toContain('maria@x.com')
  })

  test('401 vira PROVIDER_NOT_CONFIGURED e é permanente', async () => {
    const error = await build(failingWith(401).fetcher)
      .createCharge(CHARGE)
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AsaasPermanentError)
    expect((error as AsaasPermanentError).code).toBe('PAYMENT_PROVIDER_NOT_CONFIGURED')
  })

  test('429 e 5xx são temporários', async () => {
    for (const status of [429, 500, 503]) {
      const error = await build(failingWith(status).fetcher)
        .createCharge(CHARGE)
        .catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(AsaasTemporaryError)
      expect((error as AsaasTemporaryError).isTemporary).toBe(true)
      expect(isTemporaryPaymentError(error)).toBe(true)
      expect((error as AsaasTemporaryError).code).toBe('PAYMENT_PROVIDER_UNAVAILABLE')
    }
  })

  test('falha de rede é temporária e não repete a URL', async () => {
    const fetcher: FetchLike = async (input) => {
      throw new Error(`connect ECONNREFUSED ${input}`)
    }
    const error = await build(fetcher)
      .createCharge(CHARGE)
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AsaasTemporaryError)
    expect((error as Error).message).not.toContain('cpfCnpj')
  })

  test('resposta fora do formato é temporária', async () => {
    const api = fakeApi({ ...pixRoutes(), 'POST /payments': { body: { sem: 'id' } } })
    const error = await build(api.fetcher)
      .createCharge(CHARGE)
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AsaasTemporaryError)
  })
})

describe('boleto', () => {
  const routes = () => ({
    'GET /customers': EMPTY_LIST,
    'POST /customers': CUSTOMER,
    'GET /payments': EMPTY_LIST,
    'POST /payments': { body: { ...PAYMENT, billingType: 'BOLETO', externalReference: 'order-1#order-1-boleto' } },
    'GET /payments/pay_1/identificationField': {
      body: {
        identificationField: '34191.79001 01043.510047',
        barCode: '34199790700026000191790001043510047910201500',
      },
    },
  })

  test('devolve PDF, linha digitável e código de barras', async () => {
    const api = fakeApi(routes())
    const charge = await build(api.fetcher).createCharge({
      ...CHARGE,
      kind: 'boleto',
      idempotencyKey: 'order-1-boleto',
    })
    expect(charge.kind).toBe('boleto')
    expect(charge.paymentMethod).toBe('boleto')
    expect(charge.boleto).toEqual({
      url: 'https://sandbox.asaas.com/b/1',
      identificationField: '34191.79001 01043.510047',
      barCode: '34199790700026000191790001043510047910201500',
    })
  })

  test('sem documento do pagador, recusa antes de chamar a API', async () => {
    const api = fakeApi(routes())
    await expect(
      build(api.fetcher).createCharge({ ...CHARGE, kind: 'boleto', payer: { name: 'Maria' } }),
    ).rejects.toBeInstanceOf(PaymentConfigInvalidError)
    expect(api.calls).toHaveLength(0)
  })
})

describe('link de cartão', () => {
  const link = { id: '291089675759', url: 'https://sandbox.asaas.com/c/291089675759', endDate: '2026-12-03' }

  test('parcelado cria link INSTALLMENT com o máximo de parcelas', async () => {
    const api = fakeApi({ 'GET /paymentLinks': EMPTY_LIST, 'POST /paymentLinks': { body: link } })
    const charge = await build(api.fetcher).createCharge({ ...CHARGE, kind: 'payment_link', maxInstallments: 10 })
    expect(charge).toMatchObject({
      id: 'link:291089675759',
      kind: 'payment_link',
      paymentUrl: link.url,
      status: 'pending',
    })
    const creation = api.calls.find((call) => call.method === 'POST')
    expect(creation?.body).toMatchObject({
      billingType: 'CREDIT_CARD',
      chargeType: 'INSTALLMENT',
      maxInstallmentCount: 10,
      value: 57.9,
      externalReference: 'order-1#order-1-pix',
    })
    expect(JSON.stringify(creation?.body)).not.toContain('creditCard')
  })

  test('à vista cria link DETACHED, e repetir reaproveita o link', async () => {
    const api = fakeApi({ 'GET /paymentLinks': { body: { data: [link] } } })
    const charge = await build(api.fetcher).createCharge({ ...CHARGE, kind: 'payment_link' })
    expect(charge.id).toBe('link:291089675759')
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false)

    const fresh = fakeApi({ 'GET /paymentLinks': EMPTY_LIST, 'POST /paymentLinks': { body: link } })
    await build(fresh.fetcher).createCharge({ ...CHARGE, kind: 'payment_link' })
    expect(fresh.calls.find((call) => call.method === 'POST')?.body).toMatchObject({ chargeType: 'DETACHED' })
  })

  test('parcelas inválidas são recusadas', async () => {
    await expect(
      build(fakeApi({}).fetcher).createCharge({ ...CHARGE, kind: 'payment_link', maxInstallments: 0 }),
    ).rejects.toBeInstanceOf(PaymentConfigInvalidError)
  })
})

describe('cancelar e estornar', () => {
  test('cancela pagamento e link pelo recurso certo', async () => {
    const api = fakeApi({
      'DELETE /payments/pay_1': { body: { deleted: true, id: 'pay_1' } },
      'DELETE /paymentLinks/291089675759': { body: { deleted: true } },
    })
    const provider = build(api.fetcher)
    await provider.cancelCharge?.({ id: 'pay_1' })
    await provider.cancelCharge?.({ id: 'link:291089675759' })
    expect(api.calls.map((call) => `${call.method} ${call.url.pathname}`)).toEqual([
      'DELETE /v3/payments/pay_1',
      'DELETE /v3/paymentLinks/291089675759',
    ])
  })

  test('cancelar o que não existe falha como permanente', async () => {
    const error = await build(fakeApi({}).fetcher)
      .cancelCharge?.({ id: 'pay_x' })
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AsaasPermanentError)
  })

  const refundRoutes = (refunds: unknown[] = [], post: { status?: number; body: unknown } = { body: PAYMENT }) => {
    let created = false
    return {
      'GET /payments/pay_1/refunds': () => ({
        body: { data: created ? [...refunds, CREATED_REFUND] : refunds },
      }),
      'GET /payments/pay_1': { body: { ...PAYMENT, status: 'RECEIVED' } },
      'POST /payments/pay_1/refund': (call: Call) => {
        created = (post.status ?? 200) < 400
        CREATED_REFUND.value = (call.body as { value?: number }).value ?? 57.9
        CREATED_REFUND.description = (call.body as { description: string }).description
        return post
      },
    }
  }
  const CREATED_REFUND = { id: 'ref_1', status: 'DONE', value: 10, description: '' }

  test('estorno parcial manda o valor em reais e a chave na descrição', async () => {
    const api = fakeApi(refundRoutes())
    const refund = await build(api.fetcher).refundCharge?.({
      paymentId: 'pay_1',
      amount: { cents: 1000, currency: 'BRL' },
      idempotencyKey: 'refund-1-1',
    })
    const post = api.calls.find((call) => call.method === 'POST')
    expect(post?.body).toEqual({ value: 10, description: 'refund-1-1' })
    expect(refund).toMatchObject({
      id: 'ref_1',
      paymentId: 'pay_1',
      status: 'approved',
      amount: { cents: 1000, currency: 'BRL' },
    })
  })

  test('estorno total manda só a descrição e devolve o saldo', async () => {
    const api = fakeApi(refundRoutes())
    const refund = await build(api.fetcher).refundCharge?.({ paymentId: 'pay_1', idempotencyKey: 'refund-1-2' })
    expect(api.calls.find((call) => call.method === 'POST')?.body).toEqual({ description: 'refund-1-2' })
    expect(refund?.amount.cents).toBe(5790)
  })

  test('repetir com a mesma chave devolve o estorno existente sem estornar de novo', async () => {
    const api = fakeApi({
      'GET /payments/pay_1/refunds': {
        body: { data: [{ id: 'ref_9', status: 'DONE', value: 10, description: 'refund-1-1' }] },
      },
    })
    const refund = await build(api.fetcher).refundCharge?.({
      paymentId: 'pay_1',
      amount: { cents: 1000, currency: 'BRL' },
      idempotencyKey: 'refund-1-1',
    })
    expect(refund?.id).toBe('ref_9')
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
  })

  test('estorno maior que o saldo devolvível é recusado antes de escrever', async () => {
    const api = fakeApi(refundRoutes([{ id: 'ref_0', status: 'DONE', value: 50, description: 'outra' }]))
    await expect(
      build(api.fetcher).refundCharge?.({
        paymentId: 'pay_1',
        amount: { cents: 1000, currency: 'BRL' },
        idempotencyKey: 'k2',
      }),
    ).rejects.toBeInstanceOf(PaymentConfigInvalidError)
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
  })

  test('escrita sem resposta confiável é resultado desconhecido, não temporário', async () => {
    for (const status of [408, 429, 500, 503]) {
      const api = fakeApi(refundRoutes([], { status, body: { errors: [] } }))
      const error = await build(api.fetcher)
        .refundCharge?.({ paymentId: 'pay_1', idempotencyKey: 'k' })
        .catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(AsaasOutcomeUnknownError)
      expect((error as AsaasOutcomeUnknownError).isTemporary).toBe(false)
      expect((error as AsaasOutcomeUnknownError).code).toBe('PAYMENT_OUTCOME_UNKNOWN')
      expect(isTemporaryPaymentError(error)).toBe(false)
    }
  })

  test('falha de rede numa escrita também é resultado desconhecido, e no cancelamento', async () => {
    const fetcher: FetchLike = async () => {
      throw new Error('socket hang up')
    }
    const error = await build(fetcher)
      .cancelCharge?.({ id: 'pay_1' })
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AsaasOutcomeUnknownError)
  })

  test('estorno recusado pelo Asaas é erro permanente', async () => {
    const api = fakeApi(
      refundRoutes([], {
        status: 400,
        body: { errors: [{ code: 'invalid_action', description: 'Saldo insuficiente' }] },
      }),
    )
    const error = await build(api.fetcher)
      .refundCharge?.({ paymentId: 'pay_1', idempotencyKey: 'k' })
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AsaasPermanentError)
  })
})

describe('pré-autorização', () => {
  const authorizeParams = {
    amount: { cents: 100000, currency: 'BRL' },
    reference: 'caution-1',
    description: 'Caução',
    idempotencyKey: 'caution-1-auth',
    cardToken: 'token-do-cartao',
    payerIp: '203.0.113.9',
    payer: { name: 'Maria', document: '52998224725' },
  }
  const authorized = {
    ...PAYMENT,
    id: 'pay_2',
    value: 1000,
    billingType: 'CREDIT_CARD',
    externalReference: 'caution-1#caution-1-auth',
    status: 'AUTHORIZED',
  }

  test('reserva com token (nunca o número) e devolve authorized', async () => {
    const api = fakeApi({
      'GET /customers': EMPTY_LIST,
      'POST /customers': CUSTOMER,
      'GET /payments': EMPTY_LIST,
      'POST /payments': { body: authorized },
    })
    const charge = await build(api.fetcher).preAuthorize?.(authorizeParams)
    expect(charge).toMatchObject({
      id: 'pay_2',
      status: 'authorized',
      paymentMethod: 'credit_card',
      reference: 'caution-1',
    })
    const body = api.calls.find((call) => call.method === 'POST' && call.url.pathname.endsWith('/payments'))?.body
    const authorization = api.calls.find((call) => call.method === 'POST' && call.url.pathname.endsWith('/payments'))
    expect(authorization?.signal).toBeDefined()
    expect(body).toMatchObject({
      billingType: 'CREDIT_CARD',
      authorizeOnly: true,
      creditCardToken: 'token-do-cartao',
      remoteIp: '203.0.113.9',
    })
  })

  test('captura já feita devolve o estado sem capturar de novo', async () => {
    const api = fakeApi({ 'GET /payments/pay_2': { body: { ...authorized, status: 'CONFIRMED' } } })
    const charge = await build(api.fetcher).captureCharge?.({ id: 'pay_2', idempotencyKey: 'cap-1' })
    expect(charge?.status).toBe('approved')
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
  })

  test('captura de pagamento que não está autorizado é recusada', async () => {
    const api = fakeApi({ 'GET /payments/pay_2': { body: { ...authorized, status: 'PENDING' } } })
    await expect(build(api.fetcher).captureCharge?.({ id: 'pay_2', idempotencyKey: 'c' })).rejects.toBeInstanceOf(
      AsaasPermanentError,
    )
  })

  test('captura sem resposta confiável é resultado desconhecido', async () => {
    const api = fakeApi({
      'GET /payments/pay_2': { body: authorized },
      'POST /payments/pay_2/captureAuthorizedPayment': { status: 504, body: {} },
    })
    await expect(build(api.fetcher).captureCharge?.({ id: 'pay_2', idempotencyKey: 'c' })).rejects.toBeInstanceOf(
      AsaasOutcomeUnknownError,
    )
  })

  test('captura o valor inteiro', async () => {
    const api = fakeApi({
      'GET /payments/pay_2': { body: authorized },
      'POST /payments/pay_2/captureAuthorizedPayment': { body: { ...authorized, status: 'CONFIRMED' } },
    })
    const charge = await build(api.fetcher).captureCharge?.({ id: 'pay_2', idempotencyKey: 'cap-1' })
    expect(charge?.status).toBe('approved')
  })

  test('captura parcial é recusada sem capturar', async () => {
    const api = fakeApi({
      'GET /payments/pay_2': { body: authorized },
      'POST /payments/pay_2/captureAuthorizedPayment': { body: authorized },
    })
    const error = await build(api.fetcher)
      .captureCharge?.({ id: 'pay_2', amount: { cents: 500, currency: 'BRL' }, idempotencyKey: 'cap-2' })
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AsaasPermanentError)
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
  })
})

describe('webhook', () => {
  const payload = (event: string, payment: Record<string, unknown> | undefined = {}) => ({
    id: `evt_${event}`,
    event,
    dateCreated: '2026-12-02 12:00:00',
    ...(payment
      ? {
          payment: {
            id: 'pay_1',
            value: 57.9,
            billingType: 'PIX',
            externalReference: 'order-1#order-1-pix',
            ...payment,
          },
        }
      : {}),
  })
  const send = (body: unknown, headers: Record<string, string> = { 'asaas-access-token': WEBHOOK_TOKEN }) => ({
    headers,
    rawBody: new TextEncoder().encode(JSON.stringify(body)),
  })
  const provider = () => build(fakeApi({}).fetcher)

  test('PAYMENT_RECEIVED vira aprovado com id de evento, referência e valor', async () => {
    const event = await provider().parseWebhook(send(payload('PAYMENT_RECEIVED')))
    expect(event).toMatchObject({
      provider: 'asaas',
      eventId: 'evt_PAYMENT_RECEIVED',
      type: 'payment_approved',
      providerEventType: 'PAYMENT_RECEIVED',
      transactionId: 'pay_1',
      customerRef: 'order-1',
      paymentMethod: 'pix',
      amount: { cents: 5790, currency: 'BRL' },
      customer: { email: null, name: null },
    })
    expect(event.occurredAt.toISOString()).toBe('2026-12-02T15:00:00.000Z')
  })

  test('mapa de eventos', async () => {
    const expected: Record<string, string> = {
      PAYMENT_CONFIRMED: 'payment_approved',
      PAYMENT_OVERDUE: 'payment_overdue',
      PAYMENT_REFUNDED: 'payment_refunded',
      PAYMENT_CHARGEBACK_REQUESTED: 'payment_chargeback',
      PAYMENT_CHARGEBACK_DISPUTE: 'payment_chargeback',
      PAYMENT_DELETED: 'payment_failed',
      PAYMENT_CREDIT_CARD_CAPTURE_REFUSED: 'payment_failed',
      PAYMENT_AUTHORIZED: 'payment_authorized',
      PAYMENT_CREATED: 'payment_pending',
      PAYMENT_PARTIALLY_REFUNDED: 'ignored',
      PAYMENT_UPDATED: 'ignored',
    }
    for (const [name, type] of Object.entries(expected)) {
      expect(String((await provider().parseWebhook(send(payload(name)))).type)).toBe(type)
    }
  })

  test('evento sem pagamento é ignorado', async () => {
    const event = await provider().parseWebhook(send(payload('ACCOUNT_STATUS_UPDATED', undefined)))
    expect(event.type).toBe('ignored')
    expect(event.customerRef).toBeNull()
  })

  test('pagamento de link pega a referência no link', async () => {
    const api = fakeApi({
      'GET /paymentLinks/291': { body: { id: '291', externalReference: 'order-7#order-7-card' } },
    })
    const event = await build(api.fetcher).parseWebhook(
      send(payload('PAYMENT_CONFIRMED', { externalReference: null, paymentLink: '291', billingType: 'CREDIT_CARD' })),
    )
    expect(event.customerRef).toBe('order-7')
    expect(event.paymentMethod).toBe('credit_card')
  })

  test('token errado, ausente ou sem token configurado: não autorizado', async () => {
    await expect(
      provider().parseWebhook(send(payload('PAYMENT_RECEIVED'), { 'asaas-access-token': 'outro' })),
    ).rejects.toBeInstanceOf(PaymentWebhookUnauthorizedError)
    await expect(provider().parseWebhook(send(payload('PAYMENT_RECEIVED'), {}))).rejects.toBeInstanceOf(
      PaymentWebhookUnauthorizedError,
    )
    await expect(
      build(fakeApi({}).fetcher, { webhookToken: '' }).parseWebhook(
        send(payload('PAYMENT_RECEIVED'), { 'asaas-access-token': '' }),
      ),
    ).rejects.toBeInstanceOf(PaymentWebhookUnauthorizedError)
  })

  test('cabeçalho vale em qualquer caixa', async () => {
    const event = await provider().parseWebhook(
      send(payload('PAYMENT_RECEIVED'), { 'Asaas-Access-Token': WEBHOOK_TOKEN }),
    )
    expect(event.type).toBe('payment_approved')
  })

  test('corpo que não é JSON ou fora do formato é inválido', async () => {
    await expect(
      provider().parseWebhook({ headers: { 'asaas-access-token': WEBHOOK_TOKEN }, rawBody: 'nao-e-json' }),
    ).rejects.toBeInstanceOf(PaymentWebhookInvalidError)
    await expect(provider().parseWebhook(send({ event: 'PAYMENT_RECEIVED' }))).rejects.toBeInstanceOf(
      PaymentWebhookInvalidError,
    )
  })

  test('token é conferido antes de ler o corpo', async () => {
    await expect(provider().parseWebhook({ headers: {}, rawBody: 'nao-e-json' })).rejects.toBeInstanceOf(
      PaymentWebhookUnauthorizedError,
    )
  })
})

describe('conflito, limites e mapeamentos', () => {
  test('cobrança existente com outro valor é conflito, não é devolvida', async () => {
    const api = fakeApi({
      ...pixRoutes(),
      'GET /payments': { body: { data: [{ ...PAYMENT, value: 99 }] } },
    })
    await expect(build(api.fetcher).createCharge(CHARGE)).rejects.toBeInstanceOf(PaymentChargeConflictError)
    const other = fakeApi({
      ...pixRoutes(),
      'GET /payments': { body: { data: [{ ...PAYMENT, billingType: 'BOLETO' }] } },
    })
    await expect(build(other.fetcher).createCharge(CHARGE)).rejects.toBeInstanceOf(PaymentChargeConflictError)
  })

  test('link existente com outro valor também é conflito', async () => {
    const api = fakeApi({
      'GET /paymentLinks': { body: { data: [{ id: '1', url: 'https://x', value: 1, billingType: 'CREDIT_CARD' }] } },
    })
    await expect(build(api.fetcher).createCharge({ ...CHARGE, kind: 'payment_link' })).rejects.toBeInstanceOf(
      PaymentChargeConflictError,
    )
  })

  test('referência + chave acima de 100 caracteres é recusada', async () => {
    const api = fakeApi(pixRoutes())
    await expect(build(api.fetcher).createCharge({ ...CHARGE, reference: 'r'.repeat(100) })).rejects.toBeInstanceOf(
      PaymentConfigInvalidError,
    )
    expect(api.calls).toHaveLength(0)
  })

  test('sem documento, cria cliente novo em vez de procurar por e-mail', async () => {
    const api = fakeApi(pixRoutes())
    await build(api.fetcher).createCharge({ ...CHARGE, payer: { name: 'Maria', email: 'maria@x.com' } })
    expect(api.calls.some((call) => call.method === 'GET' && call.url.pathname.endsWith('/customers'))).toBe(false)
    expect(
      api.calls.find((call) => call.method === 'POST' && call.url.pathname.endsWith('/customers'))?.body,
    ).toMatchObject({
      email: 'maria@x.com',
    })
  })

  test('toda chamada leva sinal de timeout', async () => {
    const api = fakeApi(pixRoutes())
    await build(api.fetcher).createCharge(CHARGE)
    expect(api.calls.every((call) => call.signal !== undefined && call.signal !== null)).toBe(true)
  })

  test('token do webhook curto demais é recusado na configuração', () => {
    expect(() =>
      createAsaasPaymentProvider({
        apiKey: API_KEY,
        environment: 'sandbox',
        webhookToken: 'curto',
        fetch: fakeApi({}).fetcher,
      }),
    ).toThrow(PaymentConfigInvalidError)
  })

  test('mapa de status: vencida não é terminal, dunning e desconhecido explícitos', () => {
    const status = (value: string) => chargeStatusOf({ status: value })
    expect(status('AUTHORIZED')).toBe('authorized')
    expect(status('OVERDUE')).toBe('pending')
    expect(status('DUNNING_REQUESTED')).toBe('pending')
    expect(status('DUNNING_RECEIVED')).toBe('approved')
    expect(status('RECEIVED')).toBe('approved')
    expect(status('STATUS_NOVO_DO_ASAAS')).toBe('pending')
  })

  test('falha permanente ao ler o link do webhook mantém o evento, sem referência', async () => {
    const api = fakeApi({ 'GET /paymentLinks/291': { status: 404, body: {} } })
    const event = await build(api.fetcher).parseWebhook({
      headers: { 'asaas-access-token': WEBHOOK_TOKEN },
      rawBody: JSON.stringify({
        id: 'evt_1',
        event: 'PAYMENT_RECEIVED',
        payment: { id: 'pay_1', value: 10, paymentLink: '291', externalReference: null },
      }),
    })
    expect(event.type).toBe('payment_approved')
    expect(event.customerRef).toBeNull()
  })

  test('falha temporária ao ler o link do webhook relança para o Asaas reenviar', async () => {
    const api = fakeApi({ 'GET /paymentLinks/291': { status: 503, body: {} } })
    await expect(
      build(api.fetcher).parseWebhook({
        headers: { 'asaas-access-token': WEBHOOK_TOKEN },
        rawBody: JSON.stringify({
          id: 'evt_1',
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_1', value: 10, paymentLink: '291', externalReference: null },
        }),
      }),
    ).rejects.toBeInstanceOf(AsaasTemporaryError)
  })
})
