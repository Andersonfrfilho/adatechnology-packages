/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Um estorno e o que dá para fazer com ele. Aprovar exige outra pessoa: o botão fica `aria-disabled`
 * e o tooltip diz por quê. `outcome_unknown` explica antes de pedir a reconciliação.
 */

import { useState } from 'react'

import { describeError, readErrorCode } from '../lib/apiError'
import { formatCents, formatDateTime } from '../lib/format'
import { refundActionSet, refundApproval } from '../lib/refunds'
import { usePaymentsAdminApi, usePaymentsContext, usePaymentsText } from '../providers/PaymentsProvider'
import type { Charge, Refund } from '../types/payments.types'
import { RefundStatusPill } from './StatusPills'
import { Tooltip } from './Tooltip'

/** Estorno que mudou de estado por fora (outra pessoa, outra aba): a tela recarrega em vez de insistir. */
const STALE_REFUND_ERROR_CODES: readonly string[] = [
  'PAYMENT_REFUND_CONFLICT',
  'PAYMENT_REFUND_INVALID',
  'PAYMENT_CHARGE_INVALID_STATE',
  'PAYMENT_REFUND_NOT_FOUND',
]

export type RefundRowProps = {
  readonly charge: Pick<Charge, 'id' | 'currency'>
  readonly refund: Refund
  readonly onChanged: () => void
}

export function RefundRow({ charge, refund, onChanged }: RefundRowProps) {
  const api = usePaymentsAdminApi()
  const { actorId } = usePaymentsContext()
  const { messages, format, locale, timeZone, labelActor } = usePaymentsText()
  const [isBusy, setIsBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string>()
  const actions = refundActionSet(refund)
  const approval = refundApproval(refund, actorId)

  async function run(action: ((chargeId: string, refundId: string) => Promise<void>) | undefined): Promise<void> {
    if (!action || isBusy) return
    setIsBusy(true)
    setErrorMessage(undefined)
    try {
      await action(charge.id, refund.id)
      onChanged()
    } catch (error) {
      setErrorMessage(describeError(messages, error))
      const code = readErrorCode(error)
      if (code && STALE_REFUND_ERROR_CODES.includes(code)) onChanged()
    } finally {
      setIsBusy(false)
    }
  }

  const blockedText =
    approval.blockedBy === 'sameActor'
      ? messages.refundSameActor
      : approval.blockedBy === 'unknownActor'
        ? messages.refundUnknownActor
        : undefined

  return (
    <li className="apy-refund">
      <div className="apy-refund-head">
        <strong className="apy-number">{formatCents(refund.amountCents, locale, charge.currency)}</strong>
        <RefundStatusPill status={refund.status} />
        <time className="apy-hint" dateTime={refund.createdAt}>
          {formatDateTime(refund.createdAt, locale, timeZone)}
        </time>
      </div>
      <p className="apy-refund-reason">{refund.reason}</p>
      <p className="apy-hint">
        {format('refundProposedBy', { actor: labelActor(refund.proposedBy) })}
        {refund.approvedBy ? ` · ${format('refundApprovedBy', { actor: labelActor(refund.approvedBy) })}` : ''}
      </p>
      {refund.lastErrorCode ? (
        <p className="apy-error">{describeError(messages, { code: refund.lastErrorCode })}</p>
      ) : null}
      {actions.canReconcile ? <p className="apy-notice">{messages.refundReconcileExplain}</p> : null}
      <div className="apy-row-buttons">
        {actions.canApprove && api.approveRefund ? (
          <Tooltip text={blockedText ?? messages.refundApprove}>
            <button
              type="button"
              className="apy-button"
              aria-disabled={!approval.isAllowed || isBusy || undefined}
              onClick={() => approval.isAllowed && void run(api.approveRefund)}
            >
              {messages.refundApprove}
            </button>
          </Tooltip>
        ) : null}
        {actions.canSend && api.sendRefund ? (
          <button type="button" className="apy-button" disabled={isBusy} onClick={() => void run(api.sendRefund)}>
            {messages.refundSend}
          </button>
        ) : null}
        {actions.canRetry && api.retryRefund ? (
          <button type="button" className="apy-button" disabled={isBusy} onClick={() => void run(api.retryRefund)}>
            {messages.refundRetry}
          </button>
        ) : null}
        {actions.canReconcile && api.reconcileRefund ? (
          <button type="button" className="apy-button" disabled={isBusy} onClick={() => void run(api.reconcileRefund)}>
            {messages.refundReconcile}
          </button>
        ) : null}
      </div>
      {errorMessage ? (
        <p role="alert" className="apy-error">
          {errorMessage}
        </p>
      ) : null}
    </li>
  )
}
