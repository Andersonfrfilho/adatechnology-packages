/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { formatCents, formatDateTime } from '../lib/format'
import { maskPayerEmail, maskPayerName } from '../lib/payer'
import { usePaymentsText } from '../providers/PaymentsProvider'
import type { Charge } from '../types/payments.types'

function Fact({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <div className="apy-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

export function ChargeSummary({ charge }: { readonly charge: Charge }) {
  const { messages, locale, timeZone, labelReference, labelPurpose, labelProvider } = usePaymentsText()
  return (
    <section className="apy-section" aria-labelledby="apy-summary-title">
      <h3 id="apy-summary-title" className="apy-section-title">
        {messages.sectionSummary}
      </h3>
      <dl className="apy-facts">
        <Fact label={messages.fieldReference}>{labelReference(charge.reference)}</Fact>
        <Fact label={messages.fieldPurpose}>{labelPurpose(charge.purpose)}</Fact>
        <Fact label={messages.fieldProvider}>{labelProvider(charge.provider)}</Fact>
        <Fact label={messages.fieldAmount}>{formatCents(charge.amountCents, locale, charge.currency)}</Fact>
        <Fact label={messages.fieldRefunded}>{formatCents(charge.refundedCents, locale, charge.currency)}</Fact>
        <Fact label={messages.fieldDueAt}>
          {charge.dueAt ? formatDateTime(charge.dueAt, locale, timeZone) : messages.noDueDate}
        </Fact>
        <Fact label={messages.fieldCreatedAt}>{formatDateTime(charge.createdAt, locale, timeZone)}</Fact>
        {charge.statusReason ? <Fact label={messages.fieldStatusReason}>{charge.statusReason}</Fact> : null}
      </dl>
      <h4 className="apy-subtitle">{messages.sectionPayer}</h4>
      {charge.payer.name || charge.payer.email ? (
        <dl className="apy-facts">
          {charge.payer.name ? <Fact label={messages.payerName}>{maskPayerName(charge.payer.name)}</Fact> : null}
          {charge.payer.email ? <Fact label={messages.payerEmail}>{maskPayerEmail(charge.payer.email)}</Fact> : null}
        </dl>
      ) : (
        <p className="apy-hint">{messages.payerNone}</p>
      )}
    </section>
  )
}
