/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { formatCents } from '../lib/format'
import { usePaymentsText } from '../providers/PaymentsProvider'
import type { Charge } from '../types/payments.types'

export function ChargeAmount({
  charge,
}: {
  readonly charge: Pick<Charge, 'amountCents' | 'currency' | 'refundedCents'>
}) {
  const { locale, format } = usePaymentsText()
  return (
    <span className="apy-amount">
      <span>{formatCents(charge.amountCents, locale, charge.currency)}</span>
      {charge.refundedCents > 0 ? (
        <small className="apy-hint">
          {format('refundedAmount', { amount: formatCents(charge.refundedCents, locale, charge.currency) })}
        </small>
      ) : null}
    </span>
  )
}
