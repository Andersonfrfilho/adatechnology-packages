/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export function formatCents(cents: number, locale: string, currency = 'BRL'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100)
}

/** Data e hora sempre em 24 h, no fuso da empresa quando o host informa. */
export function formatDateTime(iso: string | null, locale: string, timeZone?: string): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
    hourCycle: 'h23',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso))
}

/**
 * Máscara de moeda durante a digitação: os dígitos são centavos ("2500" → 2500 → "25,00"). O campo
 * nunca aceita letra nem vírgula fora do lugar.
 */
export function parseCentsInput(raw: string): number | null {
  const digits = raw
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 11)
  return digits === '' ? null : Number(digits)
}

export function formatCentsInput(cents: number | null): string {
  if (cents === null) return ''
  const value = String(cents).padStart(3, '0')
  const integer = value.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${integer},${value.slice(-2)}`
}

/** Regra de tela, não de segurança: o PNG do QR vem do provedor via host. */
export function toQrImageSource(qrCodeBase64: string): string {
  return `data:image/png;base64,${qrCodeBase64}`
}
