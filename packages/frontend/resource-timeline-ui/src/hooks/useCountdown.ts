/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useSyncExternalStore } from 'react'

import { remainingUntil, type Remaining } from '../lib/countdown'
import { getTickSnapshot, subscribeToNothing, subscribeToTick } from '../lib/ticker'

/** Reavalia a cada segundo pelo relógio compartilhado, só enquanto falta tempo; expirado não assina nada. */
export function useCountdown(expiresAt: string | null, now: () => Date): Remaining | undefined {
  const remaining = expiresAt ? remainingUntil(expiresAt, now()) : undefined
  const isTicking = remaining !== undefined && !remaining.isExpired
  useSyncExternalStore(isTicking ? subscribeToTick : subscribeToNothing, getTickSnapshot, getTickSnapshot)
  return remaining
}
