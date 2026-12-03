/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useSyncExternalStore } from 'react'

export const MOBILE_MEDIA_QUERY = '(max-width: 639px)'

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined
  const query = window.matchMedia(MOBILE_MEDIA_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const getSnapshot = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(MOBILE_MEDIA_QUERY).matches
    : false

/** Servidor e navegador sem `matchMedia` renderizam a grade. */
export function useIsMobileLayout(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
