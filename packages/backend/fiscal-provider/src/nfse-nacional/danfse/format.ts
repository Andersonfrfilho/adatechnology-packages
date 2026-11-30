const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/u
const THOUSANDS_PATTERN = /\B(?=(\d{3})+(?!\d))/gu
const DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2}))?/u

/** Agrupa milhares sobre a string: passar por `number` devolveria o centavo arredondado em float binário. */
export function formatAmount(value: string): string {
  if (value === '') return ''
  if (!DECIMAL_PATTERN.test(value)) return value
  const [whole = '0', fraction = ''] = value.split('.')
  return `R$ ${whole.replace(THOUSANDS_PATTERN, '.')},${`${fraction}00`.slice(0, 2)}`
}

export function formatPercent(value: string): string {
  return value === '' ? '' : `${value.replace('.', ',')}%`
}

/** O instante já vem no fuso do emitente: converter para UTC mudaria a data impressa. */
export function formatDateTime(value: string): string {
  const parts = DATE_TIME_PATTERN.exec(value)
  if (parts === null) return value
  const [, year, month, day, time] = parts
  return time === undefined ? `${day}/${month}/${year}` : `${day}/${month}/${year} ${time}`
}

export function formatTaxId(value: string): string {
  const v = value.replace(/[^0-9A-Za-z]/gu, '').toUpperCase()
  if (/^[0-9A-Z]{12}\d{2}$/u.test(v) && v.length === 14) {
    return `${v.slice(0, 2)}.${v.slice(2, 5)}.${v.slice(5, 8)}/${v.slice(8, 12)}-${v.slice(12)}`
  }
  if (/^\d{11}$/u.test(v)) return `${v.slice(0, 3)}.${v.slice(3, 6)}.${v.slice(6, 9)}-${v.slice(9)}`
  return value
}

export function groupAccessKey(key: string): string {
  return (key.match(/.{1,4}/gu) ?? []).join(' ')
}
