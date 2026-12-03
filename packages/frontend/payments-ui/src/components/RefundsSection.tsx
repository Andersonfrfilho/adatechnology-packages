/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { canProposeRefund, remainingRefundableCents } from '../lib/refunds'
import { usePaymentsAdminApi, usePaymentsText } from '../providers/PaymentsProvider'
import { CHARGE_STATUS, type ChargeDetailData } from '../types/payments.types'
import { RefundProposeForm } from './RefundProposeForm'
import { RefundRow } from './RefundRow'

export type RefundsSectionProps = {
  readonly charge: ChargeDetailData
  readonly onChanged: () => void
}

export function RefundsSection({ charge, onChanged }: RefundsSectionProps) {
  const api = usePaymentsAdminApi()
  const { messages } = usePaymentsText()
  const remainingCents = remainingRefundableCents(charge, charge.refunds)
  const canPropose = Boolean(api.proposeRefund) && canProposeRefund(charge, remainingCents)
  const isPaid = charge.status === CHARGE_STATUS.APPROVED

  return (
    <section className="apy-section" aria-labelledby="apy-refunds-title">
      <h3 id="apy-refunds-title" className="apy-section-title">
        {messages.sectionRefunds}
      </h3>
      {charge.refunds.length === 0 ? (
        <p className="apy-hint">{messages.refundsEmpty}</p>
      ) : (
        <ul className="apy-refunds">
          {charge.refunds.map((refund) => (
            <RefundRow key={refund.id} charge={charge} refund={refund} onChanged={onChanged} />
          ))}
        </ul>
      )}
      {canPropose ? (
        <RefundProposeForm
          key={remainingCents}
          chargeId={charge.id}
          currency={charge.currency}
          remainingCents={remainingCents}
          onProposed={onChanged}
        />
      ) : api.proposeRefund ? (
        <p className="apy-hint">{isPaid ? messages.refundNothingLeft : messages.refundNotAllowed}</p>
      ) : null}
    </section>
  )
}
