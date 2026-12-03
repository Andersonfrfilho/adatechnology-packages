/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O pagador aparece mascarado na tela: a equipe reconhece a pessoa, o ombro de quem passa não lê o dado.
 */

/** "Maria da Silva" → "Maria S."; nome de uma palavra só fica como está. */
export function maskPayerName(name: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  const first = parts[0]
  if (!first) return ''
  const last = parts.length > 1 ? parts[parts.length - 1] : undefined
  return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first
}

/** "maria@exemplo.com" → "m***@exemplo.com". */
export function maskPayerEmail(email: string | null): string {
  const value = (email ?? '').trim()
  const at = value.indexOf('@')
  if (at < 1) return ''
  return `${value.charAt(0)}***${value.slice(at)}`
}
