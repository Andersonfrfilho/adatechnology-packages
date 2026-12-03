/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Registro de pagamento recebido fora do provedor (débito, dinheiro, transferência), com comprovante
 * opcional. Pix, cartão e boleto não se registram à mão: o módulo recusa e a tela nem oferece.
 */

import { useState, type FormEvent } from 'react'

import { describeError } from '../lib/apiError'
import { METHOD_LABEL_KEY } from '../lib/labels'
import { usePaymentsAdminApi, usePaymentsText } from '../providers/PaymentsProvider'
import { MANUAL_CHARGE_METHOD_VALUES, type Charge, type ManualChargeMethod } from '../types/payments.types'
import { MoneyControl } from './formControls'
import { ReceiptField } from './ReceiptField'
import { SelectField } from './SelectField'

export type DeskRecordFormProps = {
  /** O recebimento vale para a mesma referência e finalidade desta cobrança. */
  readonly charge: Pick<Charge, 'reference' | 'purpose' | 'amountCents'>
  readonly onRecorded: () => void
}

export function DeskRecordForm({ charge, onRecorded }: DeskRecordFormProps) {
  const api = usePaymentsAdminApi()
  const { messages } = usePaymentsText()
  const [method, setMethod] = useState<ManualChargeMethod>(MANUAL_CHARGE_METHOD_VALUES[0] ?? 'debit')
  const [amountCents, setAmountCents] = useState<number | null>(charge.amountCents)
  const [receiptObjectKey, setReceiptObjectKey] = useState<string>()
  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string>()
  const [doneMessage, setDoneMessage] = useState<string>()
  const amountError = amountCents === null || amountCents <= 0 ? messages.deskAmountRequired : undefined

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setHasSubmitted(true)
    setErrorMessage(undefined)
    setDoneMessage(undefined)
    if (amountError || amountCents === null || !api.recordDeskCharge) return
    setIsBusy(true)
    try {
      await api.recordDeskCharge({
        reference: charge.reference,
        purpose: charge.purpose,
        amountCents,
        method,
        ...(receiptObjectKey ? { receiptObjectKey } : {}),
      })
      setDoneMessage(messages.deskDone)
      onRecorded()
    } catch (error) {
      setErrorMessage(describeError(messages, error))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <form className="apy-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
      <p className="apy-hint">{messages.deskHint}</p>
      <div className="apy-grid">
        <SelectField
          id="apy-desk-method"
          label={messages.deskMethodLabel}
          value={method}
          options={MANUAL_CHARGE_METHOD_VALUES.map((value) => ({
            id: value,
            label: messages[METHOD_LABEL_KEY[value]],
          }))}
          onChange={(value) => setMethod(value as ManualChargeMethod)}
        />
        <MoneyControl
          id="apy-desk-amount"
          label={messages.deskAmount}
          value={amountCents}
          onChange={setAmountCents}
          {...(hasSubmitted && amountError ? { error: amountError } : {})}
        />
      </div>
      {api.uploadReceipt ? (
        <ReceiptField upload={api.uploadReceipt} objectKey={receiptObjectKey} onChange={setReceiptObjectKey} />
      ) : null}
      {errorMessage ? (
        <p role="alert" className="apy-error">
          {errorMessage}
        </p>
      ) : null}
      {doneMessage ? (
        <p role="status" className="apy-status apy-status--success">
          {doneMessage}
        </p>
      ) : null}
      <div className="apy-form-actions">
        <button type="submit" className="apy-button" disabled={isBusy}>
          {messages.deskSubmit}
        </button>
      </div>
    </form>
  )
}
