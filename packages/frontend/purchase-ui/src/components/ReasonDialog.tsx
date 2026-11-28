/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Pede o motivo antes de recusar, cancelar ou encerrar um pedido.
 */

import { Field } from '@adatechnology/recipes-ui'
import { useState, type FormEvent } from 'react'

import { usePurchaseText } from '../providers/PurchaseProvider'

export type ReasonDialogProps = {
  readonly title: string
  readonly label: string
  readonly isRequired?: boolean
  readonly isDanger?: boolean
  readonly onConfirm: (reason: string) => Promise<void> | void
  readonly onCancel: () => void
}

export function ReasonDialog({ title, label, isRequired = true, isDanger, onConfirm, onCancel }: ReasonDialogProps) {
  const { messages } = usePurchaseText()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (isRequired && reason.trim() === '') {
      setError(messages.reasonRequired)
      return
    }
    setIsSaving(true)
    try {
      await onConfirm(reason.trim())
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="arc-root arc-scrim" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <form className="arc-dialog" role="dialog" aria-modal="true" aria-labelledby="apu-reason-title" onSubmit={handleSubmit} noValidate>
        <h2 className="arc-title" id="apu-reason-title">
          {title}
        </h2>
        <Field id="apu-reason" label={label} {...(error ? { error } : {})}>
          {(aria) => (
            <textarea
              id="apu-reason"
              className="arc-input arc-textarea"
              value={reason}
              maxLength={500}
              onChange={(event) => {
                setReason(event.target.value)
                setError(undefined)
              }}
              {...aria}
            />
          )}
        </Field>
        <div className="arc-form-actions">
          <button type="button" className="arc-button arc-button--ghost" onClick={onCancel}>
            {messages.cancel}
          </button>
          <button type="submit" className={`arc-button${isDanger ? ' arc-button--danger' : ''}`} disabled={isSaving}>
            {messages.confirm}
          </button>
        </div>
      </form>
    </div>
  )
}
