/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Pílula de valor categórico: cada tom tem a sua cor e o texto nunca some. Com `hint`, ganha tooltip
 * (mouse, teclado e toque).
 */

import { Tooltip } from './Tooltip'

export const PILL_TONE = {
  PENDING: 'pending',
  AUTHORIZED: 'authorized',
  APPROVED: 'approved',
  FAILED: 'failed',
  REFUNDED: 'refunded',
  CHARGEBACK: 'chargeback',
  MUTED: 'muted',
} as const
export type PillTone = (typeof PILL_TONE)[keyof typeof PILL_TONE]

export type PillProps = {
  readonly tone: PillTone
  readonly label: string
  readonly hint?: string
}

export function Pill({ tone, label, hint }: PillProps) {
  const pill = <span className={`apy-pill apy-pill--${tone}`}>{label}</span>
  return hint ? (
    <Tooltip text={hint} isTargetFocusable>
      {pill}
    </Tooltip>
  ) : (
    pill
  )
}
