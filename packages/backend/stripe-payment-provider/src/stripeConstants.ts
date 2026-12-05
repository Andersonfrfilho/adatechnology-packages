/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export const STRIPE_PROVIDER_NAME = 'stripe'
export const STRIPE_API_URL = 'https://api.stripe.com'
/** Versão da API fixada (`Stripe-Version`): o comportamento não muda quando a Stripe troca o padrão da conta. `allowed_payment_method_types` existe nesta versão. */
export const STRIPE_API_VERSION = '2026-11-18.endive'
export const STRIPE_SIGNATURE_HEADER = 'stripe-signature'
/** A Stripe recomenda recusar assinatura com mais de 5 minutos (ataque de repetição). */
export const STRIPE_SIGNATURE_TOLERANCE_SECONDS = 300
export const STRIPE_REQUEST_TIMEOUT_MS = 20_000

/** Prefixos das chaves: `sk_test_`/`sk_live_` (secreta), `rk_` (restrita), `pk_` (pública), `whsec_` (webhook). */
export const STRIPE_SECRET_KEY_PREFIX = { TEST: ['sk_test_', 'rk_test_'], LIVE: ['sk_live_', 'rk_live_'] } as const
export const STRIPE_PUBLISHABLE_KEY_PREFIX = { TEST: 'pk_test_', LIVE: 'pk_live_' } as const
export const STRIPE_WEBHOOK_SECRET_PREFIX = 'whsec_'

/** Metadados que o provedor grava na PaymentIntent para reconhecer a cobrança no webhook. */
export const STRIPE_METADATA = {
  REFERENCE: 'reference',
  KIND: 'ada_charge_kind',
  SAVE_OWNER: 'ada_save_owner',
} as const

/** Eventos que mudam o estado de uma cobrança; o resto é `ignored`. */
export const STRIPE_HANDLED_EVENTS: ReadonlySet<string> = new Set([
  'payment_intent.succeeded',
  'payment_intent.processing',
  'payment_intent.requires_action',
  'payment_intent.amount_capturable_updated',
  'payment_intent.payment_failed',
  'payment_intent.canceled',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.closed',
])

/** Boleto: dias até vencer (a Stripe aceita de 0 a 60; padrão dela é 3). */
export const STRIPE_BOLETO_MAX_DAYS = 60
/** Pix: a Stripe aceita expirar de 60 s a 14 dias depois da confirmação. */
export const STRIPE_PIX_MIN_SECONDS = 60
export const STRIPE_PIX_MAX_SECONDS = 1_209_600
