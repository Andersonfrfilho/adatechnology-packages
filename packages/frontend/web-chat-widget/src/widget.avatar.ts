/**
 * Copyright (c) 2026 Ada Technology. All rights reserved.
 *
 * This source code is proprietary and confidential. Unauthorized copying,
 * modification, distribution, or use of this file, via any medium, is
 * strictly prohibited without prior written permission from Ada Technology.
 */

const ABSOLUTE_SCHEME = /^[a-z][a-z0-9+.-]*:/i

function hasUnsafeCharacter(value: string): boolean {
  return value.includes('\\') || [...value].some((character) => character.charCodeAt(0) < 32)
}

/**
 * So http(s) absoluto ou caminho relativo do proprio site viram `src` da imagem.
 *
 * O atributo vem da pagina do host, mas `javascript:`, `data:` e `//outro-host` nao tem motivo para
 * chegar a um `<img>` dentro do shadow root: o que nao e reconhecido some, e o mascote continua.
 */
export function resolveAvatarSrc(value: string | null | undefined): string | undefined {
  const candidate = value?.trim() ?? ''
  if (!candidate || hasUnsafeCharacter(candidate)) return undefined

  if (!ABSOLUTE_SCHEME.test(candidate)) return candidate.startsWith('//') ? undefined : candidate

  try {
    const { protocol, hostname } = new URL(candidate)

    return (protocol === 'https:' || protocol === 'http:') && hostname ? candidate : undefined
  } catch {
    return undefined
  }
}
