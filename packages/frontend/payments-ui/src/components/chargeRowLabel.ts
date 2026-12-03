/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { formatCents } from '../lib/format'
import type { PaymentsText } from '../providers/PaymentsProvider'
import type { Charge } from '../types/payments.types'

/** Como o item aparece no resumo de ação em massa: "Reserva 12 · R$ 50,00". */
export function chargeRowLabel(text: Pick<PaymentsText, 'locale' | 'labelReference'>, charge: Charge): string {
  return `${text.labelReference(charge.reference)} · ${formatCents(charge.amountCents, text.locale, charge.currency)}`
}
