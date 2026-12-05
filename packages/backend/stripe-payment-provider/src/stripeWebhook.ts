/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Assinatura do webhook da Stripe: cabeçalho `Stripe-Signature: t=<unix>,v1=<hex>[,v1=<hex>]`, onde
 * `v1` é HMAC-SHA256 de `<t>.<corpo cru>` com o segredo do endpoint (`whsec_...`). Mais de um `v1`
 * aparece quando o segredo está sendo trocado. Assinatura velha (fora da tolerância) é recusada.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'

import { STRIPE_SIGNATURE_TOLERANCE_SECONDS } from './stripeConstants'

export type StripeSignature = { readonly timestamp: number; readonly signatures: readonly string[] }

export function parseStripeSignature(value: string): StripeSignature | null {
  let timestamp: number | null = null
  const signatures: string[] = []
  for (const piece of value.split(',')) {
    const separator = piece.indexOf('=')
    if (separator < 0) continue
    const key = piece.slice(0, separator).trim()
    const content = piece.slice(separator + 1).trim()
    if (key === 't' && /^\d+$/.test(content)) timestamp = Number(content)
    if (key === 'v1' && /^[0-9a-f]+$/i.test(content)) signatures.push(content.toLowerCase())
  }
  return timestamp !== null && signatures.length > 0 ? { timestamp, signatures } : null
}

function rawBytes(rawBody: Uint8Array | string): Buffer {
  return typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : Buffer.from(rawBody)
}

function digest(secret: string, timestamp: number, rawBody: Uint8Array | string): string {
  return createHmac('sha256', secret).update(`${timestamp}.`).update(rawBytes(rawBody)).digest('hex')
}

/** Assina como a Stripe. Exportado para o host montar webhooks de teste. */
export function signStripeWebhook(params: { secret: string; rawBody: Uint8Array | string; timestamp: number }): string {
  return `t=${params.timestamp},v1=${digest(params.secret, params.timestamp, params.rawBody)}`
}

/** Compara em tempo constante sobre o HMAC de tamanho fixo; recusa o que passou da tolerância (nos dois sentidos). */
export function isStripeSignatureValid(params: {
  readonly secret: string
  readonly header: string
  readonly rawBody: Uint8Array | string
  readonly nowSeconds: number
  readonly toleranceSeconds?: number | undefined
}): boolean {
  if (params.secret.length === 0) return false
  const parsed = parseStripeSignature(params.header)
  if (!parsed) return false
  const tolerance = params.toleranceSeconds ?? STRIPE_SIGNATURE_TOLERANCE_SECONDS
  if (Math.abs(params.nowSeconds - parsed.timestamp) > tolerance) return false
  const expected = Buffer.from(digest(params.secret, parsed.timestamp, params.rawBody), 'hex')
  return parsed.signatures.some((candidate) => {
    const received = Buffer.from(candidate, 'hex')
    return received.length === expected.length && timingSafeEqual(received, expected)
  })
}
