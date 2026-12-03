/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * API em memória sobre os dados fictícios: filtra, ordena, pagina e aplica as mutações, para os
 * testes de comportamento e para a página de prévia. Erros saem com o `code` do módulo.
 */

import type { PaymentsAdminApi } from '../providers/types'
import type { Charge, ChargeDetailData, Paginated, Refund, WebhookEvent } from '../types/payments.types'
import { FIXTURE_ACTOR, FIXTURE_CHARGES, FIXTURE_NOW, FIXTURE_WEBHOOK_EVENTS, buildDetail } from './paymentFixtures'

export type FakeApiOptions = {
  readonly charges?: readonly Charge[]
  readonly refundsByCharge?: Readonly<Record<string, readonly Refund[]>>
  readonly events?: readonly WebhookEvent[]
  /** Ids que falham no reenvio e no reprocesso, para exercitar o resumo por item. */
  readonly failingIds?: readonly string[]
  readonly delayMs?: number
}

export type FakePaymentsApi = PaymentsAdminApi & { readonly calls: string[] }

function paginate<TItem>(items: readonly TItem[], page: number, pageSize: number): Paginated<TItem> {
  const start = (page - 1) * pageSize
  return {
    data: items.slice(start, start + pageSize),
    pagination: { total: items.length, page, pageSize, totalPages: Math.max(1, Math.ceil(items.length / pageSize)) },
  }
}

function providerError(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code })
}

export function createFakePaymentsApi(options: FakeApiOptions = {}): FakePaymentsApi {
  let charges = [...(options.charges ?? FIXTURE_CHARGES)]
  const refunds: Record<string, Refund[]> = {}
  for (const [id, list] of Object.entries(options.refundsByCharge ?? {})) refunds[id] = [...list]
  const events = [...(options.events ?? FIXTURE_WEBHOOK_EVENTS)]
  const failing = new Set(options.failingIds ?? [])
  const calls: string[] = []
  const settle = async <TValue>(value: TValue): Promise<TValue> => {
    if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs))
    return value
  }
  const updateCharge = (id: string, patch: Partial<Charge>) => {
    charges = charges.map((charge) => (charge.id === id ? { ...charge, ...patch, updatedAt: FIXTURE_NOW } : charge))
  }
  const updateRefund = (chargeId: string, refundId: string, patch: Partial<Refund>) => {
    refunds[chargeId] = (refunds[chargeId] ?? []).map((refund) =>
      refund.id === refundId ? { ...refund, ...patch } : refund,
    )
  }
  const failIfListed = (id: string) => {
    if (failing.has(id)) throw providerError('PAYMENT_PROVIDER_UNAVAILABLE')
  }

  return {
    calls,
    async listCharges(params) {
      const search = params.search?.toLowerCase()
      const filtered = charges
        .filter((charge) => !params.statuses?.length || params.statuses.includes(charge.status))
        .filter((charge) => !params.kinds?.length || params.kinds.includes(charge.kind))
        .filter((charge) => !params.reference || charge.reference === params.reference)
        .filter(
          (charge) =>
            !search ||
            `${charge.reference} ${charge.purpose} ${charge.payer.name ?? ''}`.toLowerCase().includes(search),
        )
      const key = params.sort ?? 'createdAt'
      const direction = params.order === 'asc' ? 1 : -1
      const sorted = [...filtered].sort((left, right) => {
        const a = String(left[key] ?? '')
        const b = String(right[key] ?? '')
        return key === 'amountCents'
          ? (left.amountCents - right.amountCents) * direction
          : a.localeCompare(b) * direction
      })
      return settle(paginate(sorted, params.page, params.pageSize))
    },
    async getCharge(id): Promise<ChargeDetailData> {
      const charge = charges.find((item) => item.id === id)
      if (!charge) throw providerError('PAYMENT_CHARGE_NOT_FOUND')
      return settle(buildDetail(charge, refunds[id] ?? []))
    },
    async resendCharge(id) {
      calls.push(`resend:${id}`)
      failIfListed(id)
      await settle(undefined)
    },
    async cancelCharge(id) {
      calls.push(`cancel:${id}`)
      updateCharge(id, { status: 'failed', statusReason: 'cancelled' })
      await settle(undefined)
    },
    async proposeRefund(chargeId, input) {
      calls.push(`propose:${chargeId}:${input.amountCents}`)
      const next: Refund = {
        id: `rf-new-${(refunds[chargeId]?.length ?? 0) + 1}`,
        chargeId,
        amountCents: input.amountCents,
        reason: input.reason,
        status: 'proposed',
        proposedBy: FIXTURE_ACTOR,
        approvedBy: null,
        lastErrorCode: null,
        createdAt: FIXTURE_NOW,
        updatedAt: FIXTURE_NOW,
      }
      refunds[chargeId] = [...(refunds[chargeId] ?? []), next]
      await settle(undefined)
    },
    async approveRefund(chargeId, refundId) {
      calls.push(`approve:${refundId}`)
      updateRefund(chargeId, refundId, { status: 'approved', approvedBy: FIXTURE_ACTOR })
      await settle(undefined)
    },
    async sendRefund(chargeId, refundId) {
      calls.push(`send:${refundId}`)
      updateRefund(chargeId, refundId, { status: 'sent' })
      await settle(undefined)
    },
    async retryRefund(chargeId, refundId) {
      calls.push(`retry:${refundId}`)
      updateRefund(chargeId, refundId, { status: 'approved', lastErrorCode: null })
      await settle(undefined)
    },
    async reconcileRefund(chargeId, refundId) {
      calls.push(`reconcile:${refundId}`)
      updateRefund(chargeId, refundId, { status: 'sent' })
      await settle(undefined)
    },
    async recordDeskCharge(input) {
      calls.push(`desk:${input.method}:${input.amountCents}:${input.receiptObjectKey ?? ''}`)
      await settle(undefined)
    },
    async getReceiptUrl(chargeId) {
      calls.push(`receipt:${chargeId}`)
      return settle(`https://arquivos.exemplo/comprovante/${chargeId}?assinatura=abc`)
    },
    async uploadReceipt(file) {
      calls.push(`upload:${file.name}`)
      return settle({ objectKey: `receipts/${file.name}` })
    },
    async exportCharges(request) {
      calls.push(`export:${request.scope}:${request.format}:${request.charges.length}`)
      await settle(undefined)
    },
    async listWebhookEvents(params) {
      const search = params.search?.toLowerCase()
      const filtered = events
        .filter((event) => !params.statuses?.length || params.statuses.includes(event.status))
        .filter(
          (event) => !search || `${event.reference ?? ''} ${event.providerEventType}`.toLowerCase().includes(search),
        )
      return settle(paginate(filtered, params.page, params.pageSize))
    },
    async reprocessWebhookEvent(id) {
      calls.push(`reprocess:${id}`)
      failIfListed(id)
      await settle(undefined)
    },
  }
}
