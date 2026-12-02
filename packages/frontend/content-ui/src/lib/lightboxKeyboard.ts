/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export type LightboxKeyAction = 'close' | 'previous' | 'next' | 'trap'

/** Tecla (já no `document`, então vale mesmo com o foco fora do diálogo) → o que o visualizador faz. */
export function resolveLightboxKey(event: { readonly key: string }): LightboxKeyAction | undefined {
  if (event.key === 'Escape') return 'close'
  if (event.key === 'ArrowLeft') return 'previous'
  if (event.key === 'ArrowRight') return 'next'
  if (event.key === 'Tab') return 'trap'
  return undefined
}

/**
 * Armadilha de foco: devolve o índice a focar ou `undefined` para deixar o Tab seguir.
 * `activeIndex` -1 = o foco está fora do diálogo (ex.: clicou no fundo): volta para dentro.
 */
export function resolveFocusWrap(params: {
  readonly focusableCount: number
  readonly activeIndex: number
  readonly isShift: boolean
}): number | undefined {
  const { focusableCount, activeIndex, isShift } = params
  if (focusableCount === 0) return undefined
  const last = focusableCount - 1
  if (activeIndex === -1) return isShift ? last : 0
  if (isShift && activeIndex === 0) return last
  if (!isShift && activeIndex === last) return 0
  return undefined
}
