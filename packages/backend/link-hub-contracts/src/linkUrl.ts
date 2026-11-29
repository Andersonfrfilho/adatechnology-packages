/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

const ALLOWED_SCHEMES = ['http:', 'https:', 'mailto:', 'tel:']

/**
 * Absolute http(s)/mailto/tel, or a path on the host site (`/cardapio`). Anything else
 * (`javascript:`, `data:`, protocol-relative `//evil`) is refused: the page renders these as `href`.
 */
export function isSafeLinkUrl(value: string): boolean {
  const url = value.trim()
  if (url === '' || /\s/.test(url)) return false
  if (url.startsWith('/')) return !url.startsWith('//') && !url.startsWith('/\\')
  try {
    const parsed = new URL(url)
    if (!ALLOWED_SCHEMES.includes(parsed.protocol)) return false
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.hostname !== ''
    return parsed.pathname !== ''
  } catch {
    return false
  }
}

/** Opens in a new tab only when it leaves the host site. */
export function isExternalLinkUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim())
}
