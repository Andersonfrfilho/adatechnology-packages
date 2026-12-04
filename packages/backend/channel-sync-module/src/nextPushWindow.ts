/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PushWindow } from './planBookingSync.types'

const DEFAULT_WINDOW_SECONDS = 60
const MILLISECONDS_PER_SECOND = 1000

/**
 * Funde as mudanças de uma janela num único envio: todas caem no mesmo balde (chave de idempotência) e o envio
 * roda uma janela depois, quando o balde já fechou.
 */
export function nextPushWindow(params: {
  readonly now: Date
  readonly windowSeconds?: number | undefined
}): PushWindow {
  const windowMs = (params.windowSeconds ?? DEFAULT_WINDOW_SECONDS) * MILLISECONDS_PER_SECOND
  const bucket = Math.floor(params.now.getTime() / windowMs)
  return { bucket, runAt: new Date((bucket + 1) * windowMs) }
}
