import { FiscalValidationError } from '../errors/FiscalError'

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '')
}

/** Valor monetário/percentual com 2 casas, sem notação científica (o XSD é TSDec15V2/TSDec1V2). */
export function formatDecimal2(value: number | string, field: string): string {
  const text = typeof value === 'number' ? value.toFixed(2) : String(value).trim()
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(text)) {
    throw new FiscalValidationError(`${field} inválido: "${String(value)}" (use número ≥ 0 com até 2 casas)`, { field })
  }
  const [integer, fraction = ''] = text.split('.')
  return `${integer}.${fraction.padEnd(2, '0')}`
}

/** `AAAA-MM-DDThh:mm:ss-03:00` em horário de Brasília (o XSD exige fuso explícito). */
export function formatDateTimeBrasilia(date: Date): string {
  const shifted = new Date(date.getTime() - 3 * 3600_000)
  return `${shifted.toISOString().slice(0, 19)}-03:00`
}

export function formatDateBrasilia(date: Date): string {
  return formatDateTimeBrasilia(date).slice(0, 10)
}
