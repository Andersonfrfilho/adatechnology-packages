/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Texto do pedido para o fornecedor (WhatsApp ou copiar e colar). Sem preço por padrão: o combinado fica no
 * sistema, o fornecedor confirma quantidade e entrega.
 */

import { formatDecimal, parseDecimal } from '@adatechnology/recipe-contracts'

import { formatPaymentTerms } from './schedule'

export type OrderMessageInput = {
  readonly companyName: string
  readonly number: number
  readonly supplierName: string
  readonly expectedAt: string | null
  readonly paymentTermDays: readonly number[]
  readonly notes: string
  readonly total: string
  readonly lines: readonly {
    readonly itemName: string
    readonly supplierSku: string | null
    readonly quantity: string
    readonly purchaseUnit: string
    readonly unitPrice: string
  }[]
}

/** `12.5000` → `12,5`; `3.0000` → `3`. */
export function formatQuantityPt(value: string): string {
  const [whole, fraction = ''] = value.split('.')
  const trimmed = fraction.replace(/0+$/, '')
  return trimmed ? `${whole},${trimmed}` : (whole ?? value)
}

export function formatMoneyPt(value: string): string {
  const fixed = formatDecimal(parseDecimal(value), 2)
  const [whole = '0', fraction = '00'] = fixed.split('.')
  return `R$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${fraction}`
}

function formatDatePt(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

export function buildOrderMessage(input: OrderMessageInput, options: { readonly withPrices?: boolean } = {}): string {
  const header = [`*Pedido de compra nº ${input.number}* — ${input.companyName}`, `Fornecedor: ${input.supplierName}`]
  const lines = input.lines.map((line) => {
    const sku = line.supplierSku ? ` (cód. ${line.supplierSku})` : ''
    const price = options.withPrices ? ` — ${formatMoneyPt(line.unitPrice)}/${line.purchaseUnit}` : ''
    return `• ${formatQuantityPt(line.quantity)} ${line.purchaseUnit} — ${line.itemName}${sku}${price}`
  })
  const footer: string[] = []
  if (input.expectedAt) footer.push(`Entrega: ${formatDatePt(input.expectedAt)}`)
  footer.push(`Pagamento: ${formatPaymentTerms(input.paymentTermDays)}`)
  if (options.withPrices) footer.push(`Total: ${formatMoneyPt(input.total)}`)
  if (input.notes.trim()) footer.push(`Obs.: ${input.notes.trim()}`)
  footer.push('Por favor, confirme o recebimento deste pedido.')
  return [...header, '', ...lines, '', ...footer].join('\n')
}
