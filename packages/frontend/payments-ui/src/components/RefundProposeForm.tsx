/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useState, type FormEvent } from 'react'

import { describeError } from '../lib/apiError'
import { formatCents } from '../lib/format'
import { createIdempotencyKey, REFUND_AMOUNT_ERROR, validateRefundAmount } from '../lib/refunds'
import { usePaymentsAdminApi, usePaymentsText } from '../providers/PaymentsProvider'
import { MoneyControl, TextAreaControl } from './formControls'

export type RefundProposeFormProps = {
  readonly chargeId: string
  readonly currency: string
  /** Quanto ainda pode ser devolvido (teto do valor). */
  readonly remainingCents: number
  readonly onProposed: () => void
}

export function RefundProposeForm({ chargeId, currency, remainingCents, onProposed }: RefundProposeFormProps) {
  const api = usePaymentsAdminApi()
  const { messages, format, locale } = usePaymentsText()
  const [amountCents, setAmountCents] = useState<number | null>(remainingCents)
  const [reason, setReason] = useState('')
  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey)
  const [errorMessage, setErrorMessage] = useState<string>()
  const [doneMessage, setDoneMessage] = useState<string>()

  const amountError = validateRefundAmount(amountCents, remainingCents)
  const amountText =
    amountError === REFUND_AMOUNT_ERROR.REQUIRED
      ? messages.refundAmountRequired
      : amountError === REFUND_AMOUNT_ERROR.TOO_HIGH
        ? format('refundAmountTooHigh', { max: formatCents(remainingCents, locale, currency) })
        : undefined
  const reasonText = reason.trim() === '' ? messages.refundReasonRequired : undefined

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setHasSubmitted(true)
    setDoneMessage(undefined)
    setErrorMessage(undefined)
    if (isBusy || amountError || reasonText || amountCents === null || !api.proposeRefund) return
    setIsBusy(true)
    try {
      await api.proposeRefund(chargeId, { amountCents, reason: reason.trim(), idempotencyKey })
      setIdempotencyKey(createIdempotencyKey())
      setReason('')
      setAmountCents(remainingCents)
      setHasSubmitted(false)
      setDoneMessage(messages.refundProposedDone)
      onProposed()
    } catch (error) {
      setErrorMessage(describeError(messages, error))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <form className="apy-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
      <h4 className="apy-subtitle">{messages.refundPropose}</h4>
      <p className="apy-hint">{format('refundRemaining', { amount: formatCents(remainingCents, locale, currency) })}</p>
      <div className="apy-grid">
        <MoneyControl
          id="apy-refund-amount"
          label={messages.refundAmount}
          value={amountCents}
          onChange={setAmountCents}
          {...(hasSubmitted && amountText ? { error: amountText } : {})}
        />
        <TextAreaControl
          id="apy-refund-reason"
          label={messages.refundReason}
          hint={messages.refundReasonHint}
          value={reason}
          onChange={setReason}
          {...(hasSubmitted && reasonText ? { error: reasonText } : {})}
        />
      </div>
      {errorMessage ? (
        <p role="alert" className="apy-error">
          {errorMessage}
        </p>
      ) : null}
      {/* A região viva fica sempre no DOM: leitor de tela só anuncia texto inserido numa região que já existia. */}
      <div role="status">{doneMessage ? <p className="apy-status apy-status--success">{doneMessage}</p> : null}</div>
      <div className="apy-form-actions">
        <button type="submit" className="apy-button" disabled={isBusy}>
          {messages.refundSubmit}
        </button>
      </div>
    </form>
  )
}
