/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Plugin Stripe do trio de pagamentos. Uma cobrança é uma PaymentIntent da conta que recebe.
 *
 * - `embedded`: cartão, Apple Pay e Google Pay no Payment Element da página do host. O servidor cria a
 *   intenção com o valor dele e devolve só o `clientSecret`; o navegador fala direto com a Stripe, então o
 *   número do cartão nunca passa pelo host.
 * - `pix` e `boleto`: confirmados aqui, no servidor; a resposta já traz copia-e-cola / linha digitável.
 * - Caução (`preAuthorize`): `capture_method=manual` com o PaymentMethod (`pm_...`) criado no navegador.
 * - Webhook: assinatura `Stripe-Signature` conferida sobre o corpo cru e, depois, o estado é LIDO da API
 *   (`GET /v1/payment_intents/:id`). O corpo do aviso nunca decide nada; `eventId` = `<intent>:<estado>`.
 * - Privacidade: do pagador só saem nome e e-mail. CPF e endereço vão só para a Stripe.
 */

import {
  CARD_BRAND,
  CHARGE_KIND,
  CHARGE_STATUS,
  CardRefusedError,
  PAYMENT_EVENT_TYPE,
  PAYMENT_METHOD,
  REFUND_STATUS,
  PaymentConfigInvalidError,
  PaymentProviderCapabilityMissingError,
  PaymentWebhookInvalidError,
  PaymentWebhookUnauthorizedError,
} from '@adatechnology/payment-contracts'
import type {
  CaptureChargeParams,
  CardBrand,
  EmbeddedSavedCard,
  EmbeddedSavedCardPort,
  PayWithSavedCardParams,
  PayWithSavedCardResult,
  PrepareCardSavingParams,
  Charge,
  ChargeCapablePaymentProvider,
  ChargeKind,
  ChargePayer,
  ChargeRefund,
  ChargeStatus,
  CheckoutLinkParams,
  CreateChargeParams,
  IncomingWebhook,
  Money,
  PaymentEvent,
  PaymentEventType,
  PaymentMethod,
  PreAuthorizeParams,
  RefundChargeParams,
  RefundStatus,
} from '@adatechnology/payment-contracts'

import {
  STRIPE_API_VERSION,
  STRIPE_BOLETO_MAX_DAYS,
  STRIPE_HANDLED_EVENTS,
  STRIPE_METADATA,
  STRIPE_PIX_MAX_SECONDS,
  STRIPE_PIX_MIN_SECONDS,
  STRIPE_PROVIDER_NAME,
  STRIPE_SECRET_KEY_PREFIX,
  STRIPE_SIGNATURE_HEADER,
} from './stripeConstants'
import { asObject, createStripeHttp, pick, StripeApiError, text } from './stripeHttp'
import type { FetchLike, FormValue, Json } from './stripeHttp'
import { isStripeSignatureValid } from './stripeWebhook'

export type StripeProviderConfig = {
  /** Chave secreta (ou restrita) da conta que recebe: `sk_test_...` no modo de teste, `sk_live_...` em produção. Vazio desliga. */
  readonly secretKey: string
  /** Segredo do endpoint do webhook (`whsec_...`). Vazio: todo webhook é recusado. */
  readonly webhookSecret: string
  /** Sufixo do texto da fatura do cartão (até 22 caracteres, junto do nome da conta). */
  readonly statementDescriptorSuffix?: string | undefined
  /** Versão da API (`Stripe-Version`). Sem valor vale `STRIPE_API_VERSION`, fixada no pacote. */
  readonly apiVersion?: string | undefined
  readonly apiUrl?: string | undefined
  /** Relógio para a tolerância da assinatura (testes). */
  readonly now?: (() => Date) | undefined
  /** Para teste: troca o `fetch` global. */
  readonly fetch?: FetchLike | undefined
}

/** O que a conta diz de um pagamento, para conferir aviso e fechar o caixa (bruto, taxa, líquido). */
export type StripePaymentDetails = {
  readonly id: string
  /** `status` cru da PaymentIntent (`succeeded`, `processing`, `requires_payment_method`...). */
  readonly status: string
  readonly chargeStatus: ChargeStatus
  readonly kind: ChargeKind | null
  readonly reference: string | null
  readonly amount: Money
  /** Quanto entrou de fato (zero enquanto não pago). */
  readonly receivedCents: number
  readonly refundedCents: number
  readonly isDisputed: boolean
  readonly paymentMethod: PaymentMethod | null
  /** Só com o pagamento compensado na conta: taxa da Stripe, líquido e quando fica disponível para repasse. */
  readonly settlement: {
    readonly feeCents: number
    readonly netCents: number
    readonly availableOn: Date | null
  } | null
  readonly isLiveMode: boolean
}

export type StripePaymentProvider = ChargeCapablePaymentProvider &
  EmbeddedSavedCardPort & {
    readonly isLiveMode: boolean
    /** Lê a PaymentIntent na conta (com a cobrança e o lançamento do saldo). `undefined` quando não existe. */
    getPaymentDetails(params: { readonly id: string }): Promise<StripePaymentDetails | undefined>
  }

const KIND_VALUES: ReadonlySet<string> = new Set(Object.values(CHARGE_KIND))

const CARD_BRAND_BY_STRIPE: Readonly<Record<string, CardBrand>> = {
  visa: CARD_BRAND.VISA,
  mastercard: CARD_BRAND.MASTERCARD,
  amex: CARD_BRAND.AMEX,
  american_express: CARD_BRAND.AMEX,
  diners: CARD_BRAND.DINERS,
  diners_club: CARD_BRAND.DINERS,
  discover: CARD_BRAND.DISCOVER,
  jcb: CARD_BRAND.JCB,
  elo: CARD_BRAND.ELO,
  hipercard: CARD_BRAND.HIPERCARD,
}

/** Bandeira do cartão; `display_brand` (que nomeia Elo e Hipercard) vence `brand`. */
export function stripeCardBrandOf(card: unknown): CardBrand {
  const display = text(pick(card, 'display_brand'))?.toLowerCase()
  const brand = text(pick(card, 'brand'))?.toLowerCase()
  return (display && CARD_BRAND_BY_STRIPE[display]) || (brand && CARD_BRAND_BY_STRIPE[brand]) || CARD_BRAND.OTHER
}

/** Recusa do banco ao confirmar no servidor (HTTP 402): vira a recusa do contrato, com texto para quem compra. */
const CARD_REFUSAL_MESSAGE = 'O cartão foi recusado pelo banco. Use outro cartão ou fale com o banco.'
function asCardRefusal(error: unknown): unknown {
  return error instanceof StripeApiError && error.httpStatus === 402
    ? new CardRefusedError(STRIPE_PROVIDER_NAME, CARD_REFUSAL_MESSAGE)
    : error
}

function isWalletType(value: string | null): boolean {
  return value === 'apple_pay' || value === 'google_pay' || value === 'samsung_pay' || value === 'link'
}

/** Meio de pagamento pela cobrança (`latest_charge.payment_method_details`). */
export function stripePaymentMethodOf(intent: unknown): PaymentMethod | null {
  const details = pick(intent, 'latest_charge.payment_method_details')
  const type = text(pick(details, 'type'))
  if (type === 'pix') return PAYMENT_METHOD.PIX
  if (type === 'boleto') return PAYMENT_METHOD.BOLETO
  if (type === 'card') {
    if (isWalletType(text(pick(details, 'card.wallet.type')))) return PAYMENT_METHOD.WALLET
    return text(pick(details, 'card.funding')) === 'debit' ? PAYMENT_METHOD.DEBIT_CARD : PAYMENT_METHOD.CREDIT_CARD
  }
  return type ? PAYMENT_METHOD.OTHER : null
}

function cents(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0
}

function unixDate(value: unknown): Date | null {
  return typeof value === 'number' && Number.isFinite(value) ? new Date(value * 1000) : null
}

function kindOf(intent: unknown): ChargeKind | null {
  const kind = text(pick(intent, `metadata.${STRIPE_METADATA.KIND}`))
  return kind && KIND_VALUES.has(kind) ? (kind as ChargeKind) : null
}

/**
 * Estado da cobrança pela PaymentIntent lida da API. Cartão recusado no `embedded` volta a
 * `requires_payment_method` e a pessoa tenta outro cartão: continua pendente. No Pix e no boleto,
 * voltar a `requires_payment_method` depois de um erro é expirar: falhou.
 */
export function stripeChargeStatusOf(intent: unknown): ChargeStatus {
  const status = text(pick(intent, 'status')) ?? ''
  if (status === 'succeeded') {
    if (pick(intent, 'latest_charge.disputed') === true) return CHARGE_STATUS.CHARGEBACK
    if (pick(intent, 'latest_charge.refunded') === true) return CHARGE_STATUS.REFUNDED
    return CHARGE_STATUS.APPROVED
  }
  if (status === 'requires_capture') return CHARGE_STATUS.AUTHORIZED
  if (status === 'canceled') return CHARGE_STATUS.FAILED
  if (status === 'requires_payment_method') {
    const kind = kindOf(intent)
    const hasFailed = asObject(pick(intent, 'last_payment_error')) !== undefined
    if (hasFailed && (kind === CHARGE_KIND.PIX || kind === CHARGE_KIND.BOLETO)) return CHARGE_STATUS.FAILED
  }
  return CHARGE_STATUS.PENDING
}

const EVENT_BY_STATUS: Readonly<Record<ChargeStatus, PaymentEventType>> = {
  [CHARGE_STATUS.PENDING]: PAYMENT_EVENT_TYPE.PAYMENT_PENDING,
  [CHARGE_STATUS.AUTHORIZED]: PAYMENT_EVENT_TYPE.PAYMENT_AUTHORIZED,
  [CHARGE_STATUS.APPROVED]: PAYMENT_EVENT_TYPE.PAYMENT_APPROVED,
  [CHARGE_STATUS.FAILED]: PAYMENT_EVENT_TYPE.PAYMENT_FAILED,
  [CHARGE_STATUS.REFUNDED]: PAYMENT_EVENT_TYPE.PAYMENT_REFUNDED,
  [CHARGE_STATUS.CHARGEBACK]: PAYMENT_EVENT_TYPE.PAYMENT_CHARGEBACK,
}

const REFUND_STATUS_MAP: Readonly<Record<string, RefundStatus>> = {
  succeeded: REFUND_STATUS.APPROVED,
  pending: REFUND_STATUS.PENDING,
  requires_action: REFUND_STATUS.PENDING,
  failed: REFUND_STATUS.FAILED,
  canceled: REFUND_STATUS.FAILED,
}

function intentIdOf(object: unknown): string | null {
  const id = text(pick(object, 'id'))
  if (id?.startsWith('pi_')) return id
  const reference = pick(object, 'payment_intent')
  return text(reference, pick(reference, 'id'))
}

function billingDetails(payer: ChargePayer | undefined): Record<string, FormValue> {
  const address = payer?.address
  return {
    name: payer?.name,
    email: payer?.email,
    ...(address
      ? {
          address: {
            line1: [address.street, address.number].filter(Boolean).join(', '),
            line2: [address.complement, address.district].filter(Boolean).join(' - ') || undefined,
            city: address.city,
            state: address.state,
            postal_code: address.postalCode,
            country: address.country ?? 'BR',
          },
        }
      : {}),
  }
}

function digitsOnly(value: string | undefined): string | undefined {
  const digits = value?.replace(/\D/g, '')
  return digits && digits.length > 0 ? digits : undefined
}

export function createStripePaymentProvider(config: StripeProviderConfig): StripePaymentProvider {
  const secretKey = config.secretKey.trim()
  const webhookSecret = config.webhookSecret.trim()
  const now = config.now ?? (() => new Date())
  const http = createStripeHttp({
    secretKey,
    apiUrl: config.apiUrl,
    apiVersion: config.apiVersion ?? STRIPE_API_VERSION,
    fetch: config.fetch,
  })
  const isLiveMode = STRIPE_SECRET_KEY_PREFIX.LIVE.some((prefix) => secretKey.startsWith(prefix))

  const readIntent = (id: string) =>
    http.call({
      method: 'GET',
      path: `/v1/payment_intents/${encodeURIComponent(id)}`,
      query: { expand: ['latest_charge.balance_transaction'] },
    })

  function baseIntent(params: {
    readonly kind: ChargeKind
    readonly amount: Money
    readonly reference: string
    readonly description: string
    readonly payer?: ChargePayer | undefined
  }): Record<string, FormValue> {
    return {
      amount: params.amount.cents,
      currency: params.amount.currency.toLowerCase(),
      description: params.description,
      receipt_email: params.payer?.email,
      metadata: { [STRIPE_METADATA.REFERENCE]: params.reference, [STRIPE_METADATA.KIND]: params.kind },
    }
  }

  /** A cobrança como o contrato vê, a partir da PaymentIntent da API. */
  function toCharge(
    intent: Json,
    fallback: { kind: ChargeKind; amount: Money; reference: string; expiresAt: Date | null },
  ): Charge {
    const id = text(intent['id'])
    if (!id) throw new StripeApiError(502, null, 'resposta sem id da PaymentIntent')
    const kind = kindOf(intent) ?? fallback.kind
    const status = stripeChargeStatusOf(intent)
    const pix = asObject(pick(intent, 'next_action.pix_display_qr_code'))
    const boleto = asObject(pick(intent, 'next_action.boleto_display_details'))
    const clientSecret = text(intent['client_secret'])
    const amountCents = cents(intent['amount']) || fallback.amount.cents
    const currency = (text(intent['currency']) ?? fallback.amount.currency).toUpperCase()
    return {
      provider: STRIPE_PROVIDER_NAME,
      id,
      kind,
      status,
      amount: { cents: amountCents, currency },
      reference: text(pick(intent, `metadata.${STRIPE_METADATA.REFERENCE}`)) ?? fallback.reference,
      expiresAt: unixDate(pix?.['expires_at']) ?? unixDate(boleto?.['expires_at']) ?? fallback.expiresAt,
      ...(pix && text(pix['data'])
        ? {
            pix: {
              copyPaste: text(pix['data'])!,
              qrCodeBase64: null,
              ticketUrl: text(pix['hosted_instructions_url'], pix['image_url_png']),
            },
          }
        : {}),
      ...(boleto
        ? {
            boleto: { url: text(boleto['pdf']), identificationField: text(boleto['number']), barCode: null },
            paymentUrl: text(boleto['hosted_voucher_url']) ?? undefined,
          }
        : {}),
      ...(kind === CHARGE_KIND.EMBEDDED &&
      clientSecret &&
      (status === CHARGE_STATUS.PENDING || status === CHARGE_STATUS.AUTHORIZED)
        ? { embedded: { clientSecret } }
        : {}),
      paymentMethod: stripePaymentMethodOf(intent),
    }
  }

  async function createEmbedded(params: CreateChargeParams): Promise<Charge> {
    const installments = (params.maxInstallments ?? 1) > 1
    const intent = await http.call({
      method: 'POST',
      path: '/v1/payment_intents',
      idempotencyKey: params.idempotencyKey,
      body: {
        ...baseIntent(params),
        // Cartão inclui Apple Pay e Google Pay no Payment Element (o navegador decide se mostra a carteira).
        allowed_payment_method_types: ['card'],
        statement_descriptor_suffix: config.statementDescriptorSuffix?.slice(0, 22),
        ...(installments ? { payment_method_options: { card: { installments: { enabled: true } } } } : {}),
      },
    })
    return toCharge(intent, {
      kind: CHARGE_KIND.EMBEDDED,
      amount: params.amount,
      reference: params.reference,
      expiresAt: null,
    })
  }

  async function createPix(params: CreateChargeParams): Promise<Charge> {
    const seconds = Math.round((params.expiresAt.getTime() - now().getTime()) / 1000)
    const expiresAfter = Math.min(STRIPE_PIX_MAX_SECONDS, Math.max(STRIPE_PIX_MIN_SECONDS, seconds))
    const intent = await http.call({
      method: 'POST',
      path: '/v1/payment_intents',
      idempotencyKey: params.idempotencyKey,
      body: {
        ...baseIntent(params),
        allowed_payment_method_types: ['pix'],
        payment_method_data: {
          type: 'pix',
          billing_details: { ...billingDetails(params.payer), tax_id: digitsOnly(params.payer?.document) },
        },
        payment_method_options: { pix: { expires_after_seconds: expiresAfter } },
        confirm: true,
      },
    })
    const charge = toCharge(intent, {
      kind: CHARGE_KIND.PIX,
      amount: params.amount,
      reference: params.reference,
      expiresAt: params.expiresAt,
    })
    if (!charge.pix) throw new StripeApiError(502, null, 'resposta sem next_action.pix_display_qr_code')
    return charge
  }

  async function createBoleto(params: CreateChargeParams): Promise<Charge> {
    const document = digitsOnly(params.payer?.document)
    if (!document || !params.payer?.name || !params.payer.email || !params.payer.address) {
      throw new PaymentConfigInvalidError('o boleto da Stripe exige nome, e-mail, CPF/CNPJ e endereço do pagador')
    }
    const days = Math.ceil((params.expiresAt.getTime() - now().getTime()) / 86_400_000)
    const intent = await http.call({
      method: 'POST',
      path: '/v1/payment_intents',
      idempotencyKey: params.idempotencyKey,
      body: {
        ...baseIntent(params),
        allowed_payment_method_types: ['boleto'],
        payment_method_data: {
          type: 'boleto',
          billing_details: billingDetails(params.payer),
          boleto: { tax_id: document },
        },
        payment_method_options: { boleto: { expires_after_days: Math.min(STRIPE_BOLETO_MAX_DAYS, Math.max(0, days)) } },
        confirm: true,
      },
    })
    const charge = toCharge(intent, {
      kind: CHARGE_KIND.BOLETO,
      amount: params.amount,
      reference: params.reference,
      expiresAt: params.expiresAt,
    })
    if (!charge.boleto) throw new StripeApiError(502, null, 'resposta sem next_action.boleto_display_details')
    return charge
  }

  function assertAmount(amount: Money | undefined): void {
    if (amount && (!Number.isInteger(amount.cents) || amount.cents <= 0)) {
      throw new PaymentConfigInvalidError('valor precisa ser inteiro em centavos e maior que zero')
    }
  }

  async function details(id: string): Promise<StripePaymentDetails | undefined> {
    let intent: Json
    try {
      intent = await readIntent(id)
    } catch (error) {
      if (error instanceof StripeApiError && error.httpStatus === 404) return undefined
      throw error
    }
    const balance = asObject(pick(intent, 'latest_charge.balance_transaction'))
    return {
      id: text(intent['id']) ?? id,
      status: text(intent['status']) ?? 'unknown',
      chargeStatus: stripeChargeStatusOf(intent),
      kind: kindOf(intent),
      reference: text(pick(intent, `metadata.${STRIPE_METADATA.REFERENCE}`)),
      amount: { cents: cents(intent['amount']), currency: (text(intent['currency']) ?? 'brl').toUpperCase() },
      receivedCents: cents(intent['amount_received']),
      refundedCents: cents(pick(intent, 'latest_charge.amount_refunded')),
      isDisputed: pick(intent, 'latest_charge.disputed') === true,
      paymentMethod: stripePaymentMethodOf(intent),
      settlement: balance
        ? {
            feeCents: cents(balance['fee']),
            netCents: cents(balance['net']),
            availableOn: unixDate(balance['available_on']),
          }
        : null,
      isLiveMode: intent['livemode'] === true,
    }
  }

  function ignored(reason: string, eventType: string, occurredAt: Date, eventId: string): PaymentEvent {
    return {
      provider: STRIPE_PROVIDER_NAME,
      eventId: `ignored:${eventId}:${reason}`,
      type: PAYMENT_EVENT_TYPE.IGNORED,
      providerEventType: eventType,
      occurredAt,
      subscriptionId: null,
      transactionId: null,
      customer: { email: null, name: null },
      customerRef: null,
      offerCode: null,
      planName: null,
      paymentMethod: null,
      amount: null,
      periodEndsAt: null,
    }
  }

  return {
    name: STRIPE_PROVIDER_NAME,
    paymentMethods: [
      PAYMENT_METHOD.CREDIT_CARD,
      PAYMENT_METHOD.DEBIT_CARD,
      PAYMENT_METHOD.WALLET,
      PAYMENT_METHOD.PIX,
      PAYMENT_METHOD.BOLETO,
    ],
    chargeKinds: [CHARGE_KIND.EMBEDDED, CHARGE_KIND.PIX, CHARGE_KIND.BOLETO],
    isLiveMode,
    isConfigured: () => secretKey.length > 0 && webhookSecret.length > 0,

    async createCharge(params: CreateChargeParams): Promise<Charge> {
      assertAmount(params.amount)
      if (params.kind === CHARGE_KIND.EMBEDDED) return createEmbedded(params)
      if (params.kind === CHARGE_KIND.PIX) return createPix(params)
      if (params.kind === CHARGE_KIND.BOLETO) return createBoleto(params)
      throw new PaymentProviderCapabilityMissingError(STRIPE_PROVIDER_NAME, `cobrança ${String(params.kind)}`)
    },

    async resumeCharge({ id }): Promise<Charge> {
      const intent = await readIntent(id)
      return toCharge(intent, {
        kind: CHARGE_KIND.EMBEDDED,
        amount: { cents: 0, currency: 'BRL' },
        reference: '',
        expiresAt: null,
      })
    },

    /** Cancela a intenção ainda aberta (Pix/boleto não pagos, caução não capturada: libera o limite). */
    async cancelCharge({ id }): Promise<void> {
      await http.call({
        method: 'POST',
        path: `/v1/payment_intents/${encodeURIComponent(id)}/cancel`,
        idempotencyKey: `cancel-${id}`,
      })
    },

    async refundCharge(params: RefundChargeParams): Promise<ChargeRefund> {
      assertAmount(params.amount)
      const refund = await http.call({
        method: 'POST',
        path: '/v1/refunds',
        idempotencyKey: params.idempotencyKey,
        body: { payment_intent: params.paymentId, amount: params.amount?.cents },
      })
      const id = text(refund['id'])
      if (!id || typeof refund['amount'] !== 'number')
        throw new StripeApiError(502, null, 'resposta do estorno sem id ou sem valor')
      return {
        provider: STRIPE_PROVIDER_NAME,
        id,
        paymentId: text(refund['payment_intent']) ?? params.paymentId,
        amount: { cents: cents(refund['amount']), currency: (text(refund['currency']) ?? 'brl').toUpperCase() },
        status: REFUND_STATUS_MAP[text(refund['status']) ?? ''] ?? REFUND_STATUS.PENDING,
        createdAt: unixDate(refund['created']) ?? now(),
      }
    },

    /**
     * Caução: segura o valor no cartão sem cobrar. `cardToken` é o PaymentMethod (`pm_...`) criado no
     * navegador pelo Stripe.js. Quando o banco pede autenticação (3DS), volta pendente com `embedded`
     * para o navegador concluir; depois o webhook avisa `payment_authorized`.
     */
    async preAuthorize(params: PreAuthorizeParams): Promise<Charge> {
      assertAmount(params.amount)
      const intent = await http.call({
        method: 'POST',
        path: '/v1/payment_intents',
        idempotencyKey: params.idempotencyKey,
        body: {
          ...baseIntent({ ...params, kind: CHARGE_KIND.EMBEDDED }),
          allowed_payment_method_types: ['card'],
          payment_method: params.cardToken,
          capture_method: 'manual',
          confirm: true,
          statement_descriptor_suffix: config.statementDescriptorSuffix?.slice(0, 22),
        },
      })
      return toCharge(intent, {
        kind: CHARGE_KIND.EMBEDDED,
        amount: params.amount,
        reference: params.reference,
        expiresAt: null,
      })
    },

    async captureCharge(params: CaptureChargeParams): Promise<Charge> {
      assertAmount(params.amount)
      const intent = await http.call({
        method: 'POST',
        path: `/v1/payment_intents/${encodeURIComponent(params.id)}/capture`,
        idempotencyKey: params.idempotencyKey,
        body: { amount_to_capture: params.amount?.cents },
      })
      return toCharge(intent, {
        kind: CHARGE_KIND.EMBEDDED,
        amount: params.amount ?? { cents: 0, currency: 'BRL' },
        reference: '',
        expiresAt: null,
      })
    },

    getPaymentDetails: ({ id }) => details(id),

    /**
     * Antes de confirmar no Payment Element: prende a intenção a um cliente da conta e pede para guardar
     * o cartão (`setup_future_usage`). O navegador chama `elements.fetchUpdates()` e confirma como sempre.
     */
    async prepareCardSaving(params: PrepareCardSavingParams): Promise<{ readonly providerCustomerId: string }> {
      let customerId = params.providerCustomerId
      if (!customerId) {
        // Sem nome, e-mail nem documento: o cliente da Stripe só agrupa os cartões da pessoa.
        const customer = await http.call({
          method: 'POST',
          path: '/v1/customers',
          idempotencyKey: `customer-${params.chargeId}`,
          body: { metadata: { [STRIPE_METADATA.SAVE_OWNER]: params.ownerRef } },
        })
        customerId = text(customer['id'])
        if (!customerId) throw new StripeApiError(502, null, 'resposta sem id do cliente')
      }
      await http.call({
        method: 'POST',
        path: `/v1/payment_intents/${encodeURIComponent(params.chargeId)}`,
        body: {
          customer: customerId,
          setup_future_usage: 'on_session',
          metadata: { [STRIPE_METADATA.SAVE_OWNER]: params.ownerRef },
        },
      })
      return { providerCustomerId: customerId }
    },

    async savedCardOf({ chargeId }): Promise<EmbeddedSavedCard | null> {
      const intent = await http.call({
        method: 'GET',
        path: `/v1/payment_intents/${encodeURIComponent(chargeId)}`,
        query: { expand: ['payment_method'] },
      })
      const ownerRef = text(pick(intent, `metadata.${STRIPE_METADATA.SAVE_OWNER}`))
      const customerId = text(intent['customer'], pick(intent, 'customer.id'))
      const method = asObject(intent['payment_method'])
      const card = asObject(method?.['card'])
      const token = text(method?.['id'])
      if (text(intent['status']) !== 'succeeded' || !ownerRef || !customerId || !card || !token) return null
      if (text(intent['setup_future_usage']) === null) return null
      return {
        ownerRef,
        card: {
          provider: STRIPE_PROVIDER_NAME,
          token,
          brand: stripeCardBrandOf(card),
          last4: text(card['last4']) ?? '',
          expiryMonth: cents(card['exp_month']),
          expiryYear: cents(card['exp_year']),
          providerCustomerId: customerId,
        },
      }
    },

    /** Confirma a cobrança aberta com o cartão salvo; com 3DS volta pendente para o navegador concluir. */
    async payWithSavedCard(params: PayWithSavedCardParams): Promise<PayWithSavedCardResult> {
      const path = `/v1/payment_intents/${encodeURIComponent(params.chargeId)}`
      let intent: Json
      try {
        if (params.providerCustomerId) {
          await http.call({ method: 'POST', path, body: { customer: params.providerCustomerId } })
        }
        intent = await http.call({
          method: 'POST',
          path: `${path}/confirm`,
          idempotencyKey: `saved-card-${params.chargeId}-${params.token}`,
          body: { payment_method: params.token },
        })
      } catch (error) {
        throw asCardRefusal(error)
      }
      const charge = toCharge(intent, {
        kind: CHARGE_KIND.EMBEDDED,
        amount: { cents: 0, currency: 'BRL' },
        reference: '',
        expiresAt: null,
      })
      if (text(intent['status']) === 'requires_payment_method') {
        throw new CardRefusedError(STRIPE_PROVIDER_NAME, CARD_REFUSAL_MESSAGE)
      }
      return { charge, requiresAction: text(intent['status']) === 'requires_action' }
    },

    async forgetSavedCard({ token }): Promise<void> {
      try {
        await http.call({ method: 'POST', path: `/v1/payment_methods/${encodeURIComponent(token)}/detach` })
      } catch (error) {
        // Já solto (ou apagado na conta): nada a fazer.
        if (error instanceof StripeApiError && (error.httpStatus === 400 || error.httpStatus === 404)) return
        throw error
      }
    },

    async parseWebhook({ headers, rawBody }: IncomingWebhook): Promise<PaymentEvent> {
      const signature =
        Object.entries(headers).find(([key]) => key.toLowerCase() === STRIPE_SIGNATURE_HEADER)?.[1] ?? ''
      const isValid = isStripeSignatureValid({
        secret: webhookSecret,
        header: signature,
        rawBody,
        nowSeconds: Math.floor(now().getTime() / 1000),
      })
      if (!isValid) throw new PaymentWebhookUnauthorizedError(STRIPE_PROVIDER_NAME)

      let payload: unknown
      try {
        payload = JSON.parse(typeof rawBody === 'string' ? rawBody : new TextDecoder().decode(rawBody))
      } catch {
        throw new PaymentWebhookInvalidError(STRIPE_PROVIDER_NAME, 'corpo não é JSON')
      }
      const eventId = text(pick(payload, 'id'))
      const eventType = text(pick(payload, 'type'))
      if (!eventId || !eventType) throw new PaymentWebhookInvalidError(STRIPE_PROVIDER_NAME, 'aviso sem id ou tipo')
      const occurredAt = unixDate(pick(payload, 'created')) ?? now()
      // Aviso do modo de teste numa conta de produção (ou o contrário) não mexe em nada.
      if ((pick(payload, 'livemode') === true) !== isLiveMode) return ignored('mode', eventType, occurredAt, eventId)
      if (!STRIPE_HANDLED_EVENTS.has(eventType)) return ignored('type', eventType, occurredAt, eventId)
      const intentId = intentIdOf(pick(payload, 'data.object'))
      if (!intentId) return ignored('no_intent', eventType, occurredAt, eventId)

      // O corpo não é a fonte da verdade: o estado vem da API, com a chave da conta.
      let intent: Json
      try {
        intent = await readIntent(intentId)
      } catch (error) {
        if (error instanceof StripeApiError && error.httpStatus === 404)
          return ignored('not_found', eventType, occurredAt, eventId)
        throw error
      }
      const status = stripeChargeStatusOf(intent)
      const amountCents = status === CHARGE_STATUS.APPROVED ? cents(intent['amount_received']) : cents(intent['amount'])
      return {
        provider: STRIPE_PROVIDER_NAME,
        eventId: `${intentId}:${status}`,
        type: EVENT_BY_STATUS[status],
        providerEventType: eventType,
        occurredAt,
        subscriptionId: intentId,
        transactionId: intentId,
        customer: {
          email:
            text(pick(intent, 'latest_charge.billing_details.email'), intent['receipt_email'])?.toLowerCase() ?? null,
          name: text(pick(intent, 'latest_charge.billing_details.name')),
        },
        customerRef: text(pick(intent, `metadata.${STRIPE_METADATA.REFERENCE}`)),
        offerCode: null,
        planName: null,
        paymentMethod: stripePaymentMethodOf(intent),
        amount: { cents: amountCents, currency: (text(intent['currency']) ?? 'brl').toUpperCase() },
        periodEndsAt: null,
      }
    },

    buildCheckoutUrl({ checkoutUrl, customerRef }: CheckoutLinkParams): string {
      // Payment Link da Stripe: `client_reference_id` volta na sessão. Cobrança avulsa usa `createCharge`.
      const url = new URL(checkoutUrl)
      url.searchParams.set('client_reference_id', customerRef)
      return url.toString()
    },
  }
}
