/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Respostas no formato da API da Stripe, escritas à mão: nenhum teste fala com a Stripe.
 */

import { describe, expect, test } from 'bun:test'

import {
  CHARGE_KIND,
  CHARGE_STATUS,
  PAYMENT_ERROR_CODE,
  PAYMENT_EVENT_TYPE,
  PaymentConfigInvalidError,
  PaymentOutcomeUnknownError,
  PaymentProviderUnavailableError,
  PaymentWebhookUnauthorizedError,
  supportsCharges,
  supportsPreAuthorization,
  supportsRefunds,
  supportsResume,
} from '@adatechnology/payment-contracts'

import { createStripePaymentProvider } from './StripePaymentProvider'
import { STRIPE_API_VERSION } from './stripeConstants'
import { encodeForm } from './stripeHttp'
import type { FetchLike } from './stripeHttp'
import { isStripeSignatureValid, parseStripeSignature, signStripeWebhook } from './stripeWebhook'

const SECRET = 'whsec_teste'
const NOW = new Date('2026-12-05T12:00:00Z')
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000)

type Call = { url: string; method: string; headers: Record<string, string>; body: URLSearchParams }

function fakeApi(routes: Record<string, { status?: number; body: unknown } | (() => Response)>) {
  const calls: Call[] = []
  const fetcher: FetchLike = async (url, init) => {
    const method = init?.method ?? 'GET'
    calls.push({
      url,
      method,
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: new URLSearchParams(String(init?.body ?? '')),
    })
    const route = routes[`${method} ${new URL(url).pathname}`]
    if (!route)
      return new Response(
        JSON.stringify({
          error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such object' },
        }),
        { status: 404 },
      )
    if (typeof route === 'function') return route()
    return new Response(JSON.stringify(route.body), { status: route.status ?? 200 })
  }
  return { calls, fetcher }
}

function provider(fetcher: FetchLike, overrides: { secretKey?: string; webhookSecret?: string } = {}) {
  return createStripePaymentProvider({
    secretKey: overrides.secretKey ?? 'sk_test_123',
    webhookSecret: overrides.webhookSecret ?? SECRET,
    statementDescriptorSuffix: 'RESERVA POUSADA EXEMPLO 2026',
    now: () => NOW,
    fetch: fetcher,
  })
}

const INTENT_EMBEDDED = {
  id: 'pi_1',
  object: 'payment_intent',
  amount: 150000,
  amount_received: 0,
  currency: 'brl',
  status: 'requires_payment_method',
  client_secret: 'pi_1_secret_abc',
  livemode: false,
  metadata: { reference: 'reservation:r1', ada_charge_kind: 'embedded' },
}

const SUCCEEDED_APPLE_PAY = {
  ...INTENT_EMBEDDED,
  status: 'succeeded',
  amount_received: 150000,
  latest_charge: {
    id: 'ch_1',
    refunded: false,
    disputed: false,
    amount_refunded: 0,
    billing_details: { email: 'Ana@Example.com', name: 'Ana' },
    payment_method_details: { type: 'card', card: { funding: 'credit', wallet: { type: 'apple_pay' } } },
    balance_transaction: { fee: 6024, net: 143976, available_on: 1767225600 },
  },
}

const baseCharge = {
  amount: { cents: 150000, currency: 'BRL' },
  reference: 'reservation:r1',
  description: 'Reserva RES-1',
  idempotencyKey: 'reservation-r1-full',
  expiresAt: new Date('2026-12-06T12:00:00Z'),
}

function webhook(body: unknown, options: { secret?: string; timestamp?: number } = {}) {
  const rawBody = JSON.stringify(body)
  return {
    headers: {
      'Stripe-Signature': signStripeWebhook({
        secret: options.secret ?? SECRET,
        rawBody,
        timestamp: options.timestamp ?? NOW_SECONDS,
      }),
    },
    rawBody: new TextEncoder().encode(rawBody),
  }
}

const event = (type: string, object: unknown, livemode = false) => ({
  id: `evt_${type}`,
  type,
  created: NOW_SECONDS,
  livemode,
  data: { object },
})

describe('capacidades', () => {
  test('cobra, estorna, relê e faz caução', () => {
    const stripe = provider(fakeApi({}).fetcher)
    expect(supportsCharges(stripe)).toBe(true)
    expect(supportsRefunds(stripe)).toBe(true)
    expect(supportsResume(stripe)).toBe(true)
    expect(supportsPreAuthorization(stripe)).toBe(true)
    expect(stripe.chargeKinds).toEqual([CHARGE_KIND.EMBEDDED, CHARGE_KIND.PIX, CHARGE_KIND.BOLETO])
    expect(stripe.isLiveMode).toBe(false)
  })

  test('sem segredo do webhook não está configurado', () => {
    expect(provider(fakeApi({}).fetcher, { webhookSecret: '' }).isConfigured()).toBe(false)
    expect(provider(fakeApi({}).fetcher, { secretKey: 'sk_live_x' }).isLiveMode).toBe(true)
  })
})

describe('encodeForm', () => {
  test('aninha objetos e listas como a Stripe lê', () => {
    expect(decodeURIComponent(encodeForm({ a: 1, b: { c: 'x', d: undefined }, e: ['card'] }))).toBe(
      'a=1&b[c]=x&e[0]=card',
    )
  })
})

describe('cobrança embutida (cartão, Apple Pay, Google Pay)', () => {
  test('cria a PaymentIntent só com cartão e devolve o clientSecret', async () => {
    const api = fakeApi({ 'POST /v1/payment_intents': { body: INTENT_EMBEDDED } })
    const charge = await provider(api.fetcher).createCharge({
      ...baseCharge,
      kind: CHARGE_KIND.EMBEDDED,
      payer: { email: 'ana@example.com', name: 'Ana', document: '123' },
    })
    expect(charge).toMatchObject({
      id: 'pi_1',
      kind: 'embedded',
      status: CHARGE_STATUS.PENDING,
      embedded: { clientSecret: 'pi_1_secret_abc' },
    })
    const [call] = api.calls
    expect(call?.headers['Idempotency-Key']).toBe('reservation-r1-full')
    expect(call?.headers['Authorization']).toBe('Bearer sk_test_123')
    expect(call?.headers['Stripe-Version']).toBe(STRIPE_API_VERSION)
    expect(call?.body.get('amount')).toBe('150000')
    expect(call?.body.get('currency')).toBe('brl')
    expect(call?.body.get('allowed_payment_method_types[0]')).toBe('card')
    expect(call?.body.get('metadata[reference]')).toBe('reservation:r1')
    expect(call?.body.get('metadata[ada_charge_kind]')).toBe('embedded')
    expect(call?.body.get('statement_descriptor_suffix')).toHaveLength(22)
    // O CPF não vai na cobrança embutida (o navegador coleta o que a Stripe pedir).
    expect([...call!.body.keys()].some((key) => key.includes('tax_id'))).toBe(false)
  })

  test('parcelamento só quando o host permite mais de uma parcela', async () => {
    const api = fakeApi({ 'POST /v1/payment_intents': { body: INTENT_EMBEDDED } })
    await provider(api.fetcher).createCharge({ ...baseCharge, kind: CHARGE_KIND.EMBEDDED, maxInstallments: 6 })
    expect(api.calls[0]?.body.get('payment_method_options[card][installments][enabled]')).toBe('true')
  })

  test('resumeCharge relê e devolve o segredo atual', async () => {
    const api = fakeApi({ 'GET /v1/payment_intents/pi_1': { body: INTENT_EMBEDDED } })
    const charge = await provider(api.fetcher).resumeCharge!({ id: 'pi_1' })
    expect(charge.embedded?.clientSecret).toBe('pi_1_secret_abc')
    expect(api.calls[0]?.url).toContain('expand')
  })

  test('cobrança paga não devolve segredo', async () => {
    const api = fakeApi({ 'GET /v1/payment_intents/pi_1': { body: SUCCEEDED_APPLE_PAY } })
    const charge = await provider(api.fetcher).resumeCharge!({ id: 'pi_1' })
    expect(charge.status).toBe(CHARGE_STATUS.APPROVED)
    expect(charge.embedded).toBeUndefined()
    expect(charge.paymentMethod).toBe('wallet')
  })

  test('valor quebrado é recusado antes de chamar a Stripe', async () => {
    const api = fakeApi({})
    await expect(
      provider(api.fetcher).createCharge({
        ...baseCharge,
        kind: CHARGE_KIND.EMBEDDED,
        amount: { cents: 10.5, currency: 'BRL' },
      }),
    ).rejects.toBeInstanceOf(PaymentConfigInvalidError)
    expect(api.calls).toHaveLength(0)
  })
})

describe('Pix e boleto', () => {
  test('Pix confirma no servidor e devolve o copia-e-cola', async () => {
    const api = fakeApi({
      'POST /v1/payment_intents': {
        body: {
          ...INTENT_EMBEDDED,
          id: 'pi_pix',
          status: 'requires_action',
          metadata: { reference: 'reservation:r1', ada_charge_kind: 'pix' },
          next_action: {
            type: 'pix_display_qr_code',
            pix_display_qr_code: {
              data: '00020101...',
              hosted_instructions_url: 'https://pix.stripe.com/x',
              expires_at: 1765022400,
            },
          },
        },
      },
    })
    const charge = await provider(api.fetcher).createCharge({
      ...baseCharge,
      kind: CHARGE_KIND.PIX,
      payer: { email: 'ana@example.com', name: 'Ana', document: '123.456.789-09' },
    })
    expect(charge).toMatchObject({
      kind: 'pix',
      status: CHARGE_STATUS.PENDING,
      pix: { copyPaste: '00020101...', ticketUrl: 'https://pix.stripe.com/x' },
    })
    expect(charge.embedded).toBeUndefined()
    const body = api.calls[0]!.body
    expect(body.get('confirm')).toBe('true')
    expect(body.get('payment_method_data[billing_details][tax_id]')).toBe('12345678909')
    expect(body.get('payment_method_options[pix][expires_after_seconds]')).toBe('86400')
  })

  test('boleto exige CPF e endereço e devolve a linha digitável', async () => {
    const api = fakeApi({
      'POST /v1/payment_intents': {
        body: {
          ...INTENT_EMBEDDED,
          id: 'pi_bol',
          status: 'requires_action',
          metadata: { reference: 'reservation:r1', ada_charge_kind: 'boleto' },
          next_action: {
            type: 'boleto_display_details',
            boleto_display_details: {
              number: '0123 4567',
              pdf: 'https://boleto/pdf',
              hosted_voucher_url: 'https://boleto/v',
              expires_at: 1765022400,
            },
          },
        },
      },
    })
    const stripe = provider(api.fetcher)
    await expect(
      stripe.createCharge({ ...baseCharge, kind: CHARGE_KIND.BOLETO, payer: { email: 'a@b.c', name: 'Ana' } }),
    ).rejects.toBeInstanceOf(PaymentConfigInvalidError)
    const charge = await stripe.createCharge({
      ...baseCharge,
      kind: CHARGE_KIND.BOLETO,
      payer: {
        email: 'a@b.c',
        name: 'Ana',
        document: '12345678909',
        address: { street: 'Rua A', number: '10', city: 'Ibiraci', state: 'MG', postalCode: '37990000' },
      },
    })
    expect(charge).toMatchObject({
      kind: 'boleto',
      boleto: { url: 'https://boleto/pdf', identificationField: '0123 4567' },
      paymentUrl: 'https://boleto/v',
    })
    const body = api.calls[0]!.body
    expect(body.get('payment_method_data[boleto][tax_id]')).toBe('12345678909')
    expect(body.get('payment_method_data[billing_details][address][country]')).toBe('BR')
    expect(body.get('payment_method_options[boleto][expires_after_days]')).toBe('1')
  })

  test('Pix que expirou é falha; cartão recusado no embutido continua pendente', async () => {
    const api = fakeApi({
      'GET /v1/payment_intents/pi_pix': {
        body: {
          ...INTENT_EMBEDDED,
          id: 'pi_pix',
          metadata: { ada_charge_kind: 'pix' },
          last_payment_error: { code: 'payment_intent_payment_attempt_expired' },
        },
      },
      'GET /v1/payment_intents/pi_1': { body: { ...INTENT_EMBEDDED, last_payment_error: { code: 'card_declined' } } },
    })
    const stripe = provider(api.fetcher)
    expect((await stripe.resumeCharge!({ id: 'pi_pix' })).status).toBe(CHARGE_STATUS.FAILED)
    expect((await stripe.resumeCharge!({ id: 'pi_1' })).status).toBe(CHARGE_STATUS.PENDING)
  })
})

describe('estorno, cancelamento e caução', () => {
  test('estorno parcial pela PaymentIntent', async () => {
    const api = fakeApi({
      'POST /v1/refunds': {
        body: {
          id: 're_1',
          amount: 5000,
          currency: 'brl',
          status: 'succeeded',
          payment_intent: 'pi_1',
          created: NOW_SECONDS,
        },
      },
    })
    const refund = await provider(api.fetcher).refundCharge!({
      paymentId: 'pi_1',
      amount: { cents: 5000, currency: 'BRL' },
      idempotencyKey: 'refund-1',
    })
    expect(refund).toMatchObject({
      id: 're_1',
      paymentId: 'pi_1',
      amount: { cents: 5000, currency: 'BRL' },
      status: 'approved',
    })
    expect(api.calls[0]?.body.get('payment_intent')).toBe('pi_1')
    expect(api.calls[0]?.headers['Idempotency-Key']).toBe('refund-1')
  })

  test('cancelar usa a rota de cancelamento', async () => {
    const api = fakeApi({
      'POST /v1/payment_intents/pi_1/cancel': { body: { ...INTENT_EMBEDDED, status: 'canceled' } },
    })
    await provider(api.fetcher).cancelCharge!({ id: 'pi_1' })
    expect(api.calls[0]?.method).toBe('POST')
  })

  test('caução segura o valor e captura depois', async () => {
    const api = fakeApi({
      'POST /v1/payment_intents': { body: { ...INTENT_EMBEDDED, id: 'pi_hold', status: 'requires_capture' } },
      'POST /v1/payment_intents/pi_hold/capture': { body: { ...SUCCEEDED_APPLE_PAY, id: 'pi_hold' } },
    })
    const stripe = provider(api.fetcher)
    const held = await stripe.preAuthorize!({ ...baseCharge, cardToken: 'pm_card_visa', payerIp: '1.2.3.4' })
    expect(held.status).toBe(CHARGE_STATUS.AUTHORIZED)
    expect(api.calls[0]?.body.get('capture_method')).toBe('manual')
    expect(api.calls[0]?.body.get('payment_method')).toBe('pm_card_visa')
    const captured = await stripe.captureCharge!({
      id: 'pi_hold',
      amount: { cents: 50000, currency: 'BRL' },
      idempotencyKey: 'cap-1',
    })
    expect(captured.status).toBe(CHARGE_STATUS.APPROVED)
    expect(api.calls[1]?.body.get('amount_to_capture')).toBe('50000')
  })
})

describe('erros da API', () => {
  test('chave recusada vira provedor não configurado; 5xx na escrita é resultado desconhecido; 5xx na leitura é indisponível', async () => {
    const unauthorized = fakeApi({
      'POST /v1/payment_intents': { status: 401, body: { error: { message: 'Invalid API Key' } } },
    })
    await expect(
      provider(unauthorized.fetcher).createCharge({ ...baseCharge, kind: CHARGE_KIND.EMBEDDED }),
    ).rejects.toMatchObject({ code: PAYMENT_ERROR_CODE.PROVIDER_NOT_CONFIGURED })
    const down = fakeApi({
      'POST /v1/payment_intents': { status: 503, body: {} },
      'GET /v1/payment_intents/pi_1': { status: 500, body: {} },
    })
    await expect(
      provider(down.fetcher).createCharge({ ...baseCharge, kind: CHARGE_KIND.EMBEDDED }),
    ).rejects.toBeInstanceOf(PaymentOutcomeUnknownError)
    await expect(provider(down.fetcher).getPaymentDetails({ id: 'pi_1' })).rejects.toBeInstanceOf(
      PaymentProviderUnavailableError,
    )
  })
})

describe('detalhes para conferir e fechar o caixa', () => {
  test('traz bruto, taxa, líquido e repasse', async () => {
    const api = fakeApi({ 'GET /v1/payment_intents/pi_1': { body: SUCCEEDED_APPLE_PAY } })
    const details = await provider(api.fetcher).getPaymentDetails({ id: 'pi_1' })
    expect(details).toMatchObject({
      chargeStatus: CHARGE_STATUS.APPROVED,
      kind: 'embedded',
      reference: 'reservation:r1',
      receivedCents: 150000,
      paymentMethod: 'wallet',
      settlement: { feeCents: 6024, netCents: 143976 },
    })
  })

  test('pagamento que não existe é undefined', async () => {
    expect(await provider(fakeApi({}).fetcher).getPaymentDetails({ id: 'pi_x' })).toBeUndefined()
  })
})

describe('assinatura do webhook', () => {
  test('confere, aceita mais de um v1 e recusa fora da tolerância', () => {
    const rawBody = '{"id":"evt_1"}'
    const header = signStripeWebhook({ secret: SECRET, rawBody, timestamp: NOW_SECONDS })
    expect(isStripeSignatureValid({ secret: SECRET, header, rawBody, nowSeconds: NOW_SECONDS })).toBe(true)
    expect(
      isStripeSignatureValid({ secret: SECRET, header: `${header},v1=deadbeef`, rawBody, nowSeconds: NOW_SECONDS }),
    ).toBe(true)
    expect(isStripeSignatureValid({ secret: 'whsec_outro', header, rawBody, nowSeconds: NOW_SECONDS })).toBe(false)
    expect(isStripeSignatureValid({ secret: SECRET, header, rawBody: `${rawBody} `, nowSeconds: NOW_SECONDS })).toBe(
      false,
    )
    expect(isStripeSignatureValid({ secret: SECRET, header, rawBody, nowSeconds: NOW_SECONDS + 301 })).toBe(false)
    expect(isStripeSignatureValid({ secret: '', header, rawBody, nowSeconds: NOW_SECONDS })).toBe(false)
    expect(parseStripeSignature('lixo')).toBeNull()
  })
})

describe('parseWebhook', () => {
  test('pagamento aprovado vem da API, não do corpo', async () => {
    const api = fakeApi({ 'GET /v1/payment_intents/pi_1': { body: SUCCEEDED_APPLE_PAY } })
    // O corpo diz "succeeded" com outro valor: quem decide é a leitura da API.
    const parsed = await provider(api.fetcher).parseWebhook(
      webhook(event('payment_intent.succeeded', { id: 'pi_1', amount: 1 })),
    )
    expect(parsed).toMatchObject({
      provider: 'stripe',
      eventId: 'pi_1:approved',
      type: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
      subscriptionId: 'pi_1',
      transactionId: 'pi_1',
      customerRef: 'reservation:r1',
      paymentMethod: 'wallet',
      amount: { cents: 150000, currency: 'BRL' },
      customer: { email: 'ana@example.com', name: 'Ana' },
    })
  })

  test('estorno total e contestação chegam pela cobrança', async () => {
    const refunded = {
      ...SUCCEEDED_APPLE_PAY,
      latest_charge: { ...SUCCEEDED_APPLE_PAY.latest_charge, refunded: true, amount_refunded: 150000 },
    }
    const disputed = { ...SUCCEEDED_APPLE_PAY, latest_charge: { ...SUCCEEDED_APPLE_PAY.latest_charge, disputed: true } }
    const refundedApi = fakeApi({ 'GET /v1/payment_intents/pi_1': { body: refunded } })
    const disputedApi = fakeApi({ 'GET /v1/payment_intents/pi_1': { body: disputed } })
    expect(
      (
        await provider(refundedApi.fetcher).parseWebhook(
          webhook(event('charge.refunded', { id: 'ch_1', payment_intent: 'pi_1' })),
        )
      ).type,
    ).toBe(PAYMENT_EVENT_TYPE.PAYMENT_REFUNDED)
    expect(
      (
        await provider(disputedApi.fetcher).parseWebhook(
          webhook(event('charge.dispute.created', { id: 'dp_1', payment_intent: 'pi_1' })),
        )
      ).type,
    ).toBe(PAYMENT_EVENT_TYPE.PAYMENT_CHARGEBACK)
  })

  test('assinatura errada é recusada antes de qualquer chamada', async () => {
    const api = fakeApi({ 'GET /v1/payment_intents/pi_1': { body: SUCCEEDED_APPLE_PAY } })
    await expect(
      provider(api.fetcher).parseWebhook(
        webhook(event('payment_intent.succeeded', { id: 'pi_1' }), { secret: 'whsec_falso' }),
      ),
    ).rejects.toBeInstanceOf(PaymentWebhookUnauthorizedError)
    await expect(
      provider(api.fetcher).parseWebhook(
        webhook(event('payment_intent.succeeded', { id: 'pi_1' }), { timestamp: NOW_SECONDS - 3600 }),
      ),
    ).rejects.toBeInstanceOf(PaymentWebhookUnauthorizedError)
    expect(api.calls).toHaveLength(0)
  })

  test('evento de outro modo, tipo desconhecido ou intenção que não existe é ignorado', async () => {
    const api = fakeApi({})
    const stripe = provider(api.fetcher)
    expect((await stripe.parseWebhook(webhook(event('payment_intent.succeeded', { id: 'pi_1' }, true)))).type).toBe(
      PAYMENT_EVENT_TYPE.IGNORED,
    )
    expect((await stripe.parseWebhook(webhook(event('customer.created', { id: 'cus_1' })))).type).toBe(
      PAYMENT_EVENT_TYPE.IGNORED,
    )
    expect((await stripe.parseWebhook(webhook(event('payment_intent.succeeded', { id: 'pi_nao_existe' })))).type).toBe(
      PAYMENT_EVENT_TYPE.IGNORED,
    )
    expect(api.calls).toHaveLength(1)
  })
})

describe('cartão salvo', () => {
  test('a capacidade aparece para o host', async () => {
    const { supportsEmbeddedSavedCards } = await import('@adatechnology/payment-contracts')
    expect(supportsEmbeddedSavedCards(provider(fakeApi({}).fetcher))).toBe(true)
  })

  test('preparar cria o cliente sem dado pessoal e marca a intenção para guardar', async () => {
    const { calls, fetcher } = fakeApi({
      'POST /v1/customers': { body: { id: 'cus_1' } },
      'POST /v1/payment_intents/pi_1': { body: INTENT_EMBEDDED },
    })
    const result = await provider(fetcher).prepareCardSaving({
      chargeId: 'pi_1',
      providerCustomerId: null,
      ownerRef: 'guest:g1',
    })
    expect(result.providerCustomerId).toBe('cus_1')
    const customer = calls.find((call) => call.url.endsWith('/v1/customers'))
    expect([...customer!.body.keys()]).toEqual(['metadata[ada_save_owner]'])
    const update = calls.find((call) => call.url.endsWith('/v1/payment_intents/pi_1'))
    expect(update?.body.get('customer')).toBe('cus_1')
    expect(update?.body.get('setup_future_usage')).toBe('on_session')
    expect(update?.body.get('metadata[ada_save_owner]')).toBe('guest:g1')
  })

  test('preparar com cliente que já existe não cria outro', async () => {
    const { calls, fetcher } = fakeApi({ 'POST /v1/payment_intents/pi_1': { body: INTENT_EMBEDDED } })
    await provider(fetcher).prepareCardSaving({ chargeId: 'pi_1', providerCustomerId: 'cus_9', ownerRef: 'guest:g1' })
    expect(calls.some((call) => call.url.endsWith('/v1/customers'))).toBe(false)
    expect(calls[0]?.body.get('customer')).toBe('cus_9')
  })

  test('depois de pago devolve o token com bandeira e final', async () => {
    const { fetcher } = fakeApi({
      'GET /v1/payment_intents/pi_1': {
        body: {
          ...INTENT_EMBEDDED,
          status: 'succeeded',
          customer: 'cus_1',
          setup_future_usage: 'on_session',
          metadata: { ...INTENT_EMBEDDED.metadata, ada_save_owner: 'guest:g1' },
          payment_method: {
            id: 'pm_1',
            card: { brand: 'visa', display_brand: 'elo', last4: '4242', exp_month: 8, exp_year: 2030 },
          },
        },
      },
    })
    const saved = await provider(fetcher).savedCardOf({ chargeId: 'pi_1' })
    expect(saved).toEqual({
      ownerRef: 'guest:g1',
      card: {
        provider: 'stripe',
        token: 'pm_1',
        brand: 'elo',
        last4: '4242',
        expiryMonth: 8,
        expiryYear: 2030,
        providerCustomerId: 'cus_1',
      },
    })
  })

  test('intenção não marcada ou não paga não devolve cartão', async () => {
    const { fetcher } = fakeApi({
      'GET /v1/payment_intents/pi_1': {
        body: {
          ...INTENT_EMBEDDED,
          customer: 'cus_1',
          payment_method: { id: 'pm_1', card: { brand: 'visa', last4: '1' } },
        },
      },
    })
    expect(await provider(fetcher).savedCardOf({ chargeId: 'pi_1' })).toBeNull()
  })

  test('pagar com o salvo confirma a mesma intenção', async () => {
    const { calls, fetcher } = fakeApi({
      'POST /v1/payment_intents/pi_1': { body: INTENT_EMBEDDED },
      'POST /v1/payment_intents/pi_1/confirm': { body: { ...INTENT_EMBEDDED, status: 'succeeded' } },
    })
    const result = await provider(fetcher).payWithSavedCard({
      chargeId: 'pi_1',
      token: 'pm_1',
      providerCustomerId: 'cus_1',
    })
    expect(result.requiresAction).toBe(false)
    expect(result.charge.status).toBe(CHARGE_STATUS.APPROVED)
    expect(calls[0]?.body.get('customer')).toBe('cus_1')
    expect(calls[1]?.body.get('payment_method')).toBe('pm_1')
  })

  test('3DS volta pendente com o segredo para o navegador', async () => {
    const { fetcher } = fakeApi({
      'POST /v1/payment_intents/pi_1': { body: INTENT_EMBEDDED },
      'POST /v1/payment_intents/pi_1/confirm': { body: { ...INTENT_EMBEDDED, status: 'requires_action' } },
    })
    const result = await provider(fetcher).payWithSavedCard({
      chargeId: 'pi_1',
      token: 'pm_1',
      providerCustomerId: 'cus_1',
    })
    expect(result.requiresAction).toBe(true)
    expect(result.charge.embedded?.clientSecret).toBe('pi_1_secret_abc')
  })

  test('recusa do banco vira CardRefusedError', async () => {
    const { fetcher } = fakeApi({
      'POST /v1/payment_intents/pi_1': { body: INTENT_EMBEDDED },
      'POST /v1/payment_intents/pi_1/confirm': {
        status: 402,
        body: { error: { type: 'card_error', code: 'card_declined', message: 'Your card was declined.' } },
      },
    })
    const error = await provider(fetcher)
      .payWithSavedCard({ chargeId: 'pi_1', token: 'pm_1', providerCustomerId: 'cus_1' })
      .catch((caught: unknown) => caught)
    expect((error as { code?: string }).code).toBe(PAYMENT_ERROR_CODE.CARD_REFUSED)
  })

  test('esquecer solta o cartão e ignora o que já não existe', async () => {
    const { calls, fetcher } = fakeApi({ 'POST /v1/payment_methods/pm_1/detach': { body: { id: 'pm_1' } } })
    await provider(fetcher).forgetSavedCard({ token: 'pm_1' })
    await provider(fetcher).forgetSavedCard({ token: 'pm_2' })
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual([
      '/v1/payment_methods/pm_1/detach',
      '/v1/payment_methods/pm_2/detach',
    ])
  })
})
