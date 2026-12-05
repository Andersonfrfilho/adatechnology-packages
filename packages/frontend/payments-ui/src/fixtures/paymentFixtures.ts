/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Dados fictícios para testes e para a página de prévia: todas as situações, formas e estados de
 * estorno e de aviso. Nada daqui é de empresa real.
 */

import type {
  Charge,
  ChargeDetailData,
  ChargeKind,
  ChargeStatus,
  Refund,
  RefundStatus,
  WebhookEvent,
} from '../types/payments.types'

export const FIXTURE_NOW = '2026-12-02T15:00:00.000Z'
export const FIXTURE_ACTOR = 'user-ana'
export const FIXTURE_OTHER_ACTOR = 'user-bruno'

/** PNG 1x1 branco: o QR de verdade vem do provedor; aqui só precisa ser uma imagem válida. */
export const FIXTURE_QR_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

export const FIXTURE_PIX_CODE =
  '00020126580014br.gov.bcb.pix0136a1b2c3d4-0000-4000-8000-123456789abc520400005303986540550.005802BR5913Loja Exemplo6009Sao Paulo62070503***6304ABCD'

const basePix = {
  copyPaste: FIXTURE_PIX_CODE,
  qrCodeBase64: FIXTURE_QR_BASE64,
  ticketUrl: 'https://pagamentos.exemplo/pix/1',
}
const baseBoleto = {
  url: 'https://pagamentos.exemplo/boleto/1.pdf',
  identificationField: '23793.38128 60000.000003 00000.000408 1 98760000005000',
  barCode: '23791987600000050003812860000000000040',
}

type ChargeSeed = {
  readonly index: number
  readonly status: ChargeStatus
  readonly kind: ChargeKind
  readonly cents: number
}

const PAYMENT_METHOD_BY_KIND: Record<ChargeKind, Charge['paymentMethod']> = {
  pix: 'pix',
  payment_link: 'credit_card',
  embedded: 'credit_card',
  boleto: 'boleto',
  desk: null,
}

function buildCharge(seed: ChargeSeed): Charge {
  const created = new Date(Date.parse(FIXTURE_NOW) - seed.index * 3_600_000 * 7).toISOString()
  const isDesk = seed.kind === 'desk'
  return {
    id: `ch-${seed.index}`,
    reference: `order:${1000 + seed.index}`,
    purpose: seed.index % 2 === 0 ? 'deposit' : 'balance',
    kind: seed.kind,
    manualMethod: isDesk ? 'debit' : null,
    amountCents: seed.cents,
    currency: 'BRL',
    refundedCents: seed.status === 'refunded' ? seed.cents : 0,
    status: seed.status,
    statusReason: seed.status === 'failed' ? 'expired' : null,
    provider: isDesk ? 'manual' : 'provedor-exemplo',
    paymentMethod: PAYMENT_METHOD_BY_KIND[seed.kind],
    dueAt: isDesk ? null : new Date(Date.parse(FIXTURE_NOW) + (seed.index - 4) * 86_400_000).toISOString(),
    payer: { name: 'Maria da Silva Souza', email: 'maria.souza@exemplo.com' },
    pix: seed.kind === 'pix' ? basePix : null,
    paymentUrl: seed.kind === 'payment_link' ? 'https://pagamentos.exemplo/link/abc' : null,
    boleto: seed.kind === 'boleto' ? baseBoleto : null,
    recordedBy: isDesk ? FIXTURE_OTHER_ACTOR : null,
    hasReceipt: isDesk,
    createdAt: created,
    updatedAt: seed.status === 'pending' ? created : new Date(Date.parse(created) + 1_800_000).toISOString(),
  }
}

const STATUSES: readonly ChargeStatus[] = ['pending', 'approved', 'failed', 'authorized', 'refunded', 'chargeback']
const KINDS: readonly ChargeKind[] = ['pix', 'payment_link', 'boleto', 'desk']

/** 26 cobranças: duas páginas de 20 e todas as combinações de situação e forma. */
export const FIXTURE_CHARGES: readonly Charge[] = Array.from({ length: 26 }, (_, index) =>
  buildCharge({
    index: index + 1,
    status: STATUSES[index % STATUSES.length] ?? 'pending',
    kind: KINDS[index % KINDS.length] ?? 'pix',
    cents: 5_000 + index * 1_250,
  }),
)

export function buildRefund(overrides: Partial<Refund> & Pick<Refund, 'id' | 'status' | 'amountCents'>): Refund {
  return {
    chargeId: 'ch-2',
    reason: 'Cliente desistiu da reserva',
    proposedBy: FIXTURE_OTHER_ACTOR,
    approvedBy: null,
    lastErrorCode: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    ...overrides,
  }
}

export const FIXTURE_REFUND_STATUSES: readonly RefundStatus[] = [
  'proposed',
  'approved',
  'sent',
  'failed',
  'outcome_unknown',
]

/** Cobrança paga com um estorno em cada estado: mostra todas as ações e o teto. */
export function buildDetail(charge: Charge, refunds: readonly Refund[] = []): ChargeDetailData {
  return { ...charge, refunds }
}

export const FIXTURE_APPROVED_CHARGE: Charge = {
  ...buildCharge({ index: 2, status: 'approved', kind: 'pix', cents: 20_000 }),
  id: 'ch-2',
}

export const FIXTURE_REFUNDS: readonly Refund[] = [
  buildRefund({ id: 'rf-1', status: 'proposed', amountCents: 2_000, proposedBy: FIXTURE_ACTOR }),
  buildRefund({ id: 'rf-2', status: 'proposed', amountCents: 1_000, proposedBy: FIXTURE_OTHER_ACTOR }),
  buildRefund({ id: 'rf-3', status: 'approved', amountCents: 1_500, approvedBy: FIXTURE_ACTOR }),
  buildRefund({
    id: 'rf-4',
    status: 'failed',
    amountCents: 500,
    approvedBy: FIXTURE_ACTOR,
    lastErrorCode: 'PAYMENT_PROVIDER_REJECTED',
  }),
  buildRefund({
    id: 'rf-5',
    status: 'outcome_unknown',
    amountCents: 800,
    approvedBy: FIXTURE_ACTOR,
    lastErrorCode: 'PAYMENT_OUTCOME_UNKNOWN',
  }),
  buildRefund({ id: 'rf-6', status: 'sent', amountCents: 700, approvedBy: FIXTURE_ACTOR }),
]

export const FIXTURE_WEBHOOK_EVENTS: readonly WebhookEvent[] = Array.from({ length: 7 }, (_, index) => ({
  id: `wh-${index + 1}`,
  provider: 'provedor-exemplo',
  eventId: `evt-${index + 1}`,
  type: index % 2 === 0 ? 'payment_approved' : 'payment_failed',
  providerEventType: index % 2 === 0 ? 'payment.updated' : 'payment.failed',
  reference: index === 3 ? null : `order:${1000 + index}`,
  amountCents: 5_000,
  currency: 'BRL',
  status: index % 3 === 0 ? 'unmatched' : 'failed',
  attempts: index + 1,
  lastError: index % 3 === 0 ? null : 'valor divergente: esperado 5000, recebido 4000',
  lastErrorCode: index % 3 === 0 ? null : 'AMOUNT_MISMATCH',
  expectedAmountCents: index % 3 === 0 ? null : 5_000,
  receivedAmountCents: index % 3 === 0 ? null : 4_000,
  occurredAt: '2026-12-02T10:00:00.000Z',
  receivedAt: '2026-12-02T10:00:05.000Z',
}))
