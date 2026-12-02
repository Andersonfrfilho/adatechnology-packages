/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useId, useState } from 'react'

import { isNoteValid, NOTE_MAX_LENGTH } from '../lib/moderation'
import { useContentText } from '../providers/ContentProvider'
import { ActionDialog } from './ActionDialog'

export type ModerationNoteDialogProps = {
  readonly title: string
  readonly confirmLabel: string
  /** Recusar exige motivo (1 a 500); despublicar aceita vazio. */
  readonly isRequired: boolean
  readonly isBusy?: boolean
  readonly error?: string | undefined
  readonly onConfirm: (note: string) => void
  readonly onClose: () => void
}

/** Motivo que o hóspede vai ver, junto da decisão da equipe. */
export function ModerationNoteDialog({
  title,
  confirmLabel,
  isRequired,
  isBusy,
  error,
  onConfirm,
  onClose,
}: ModerationNoteDialogProps) {
  const { messages, format } = useContentText()
  const fieldId = useId()
  const [note, setNote] = useState('')
  const [hasTriedConfirm, setHasTriedConfirm] = useState(false)
  const isInvalid = !isNoteValid(note, isRequired)

  function handleConfirm(): void {
    setHasTriedConfirm(true)
    if (!isInvalid) onConfirm(note.trim())
  }

  return (
    <ActionDialog
      title={title}
      confirmLabel={confirmLabel}
      {...(isBusy === undefined ? {} : { isBusy })}
      error={error}
      onConfirm={handleConfirm}
      onClose={onClose}
    >
      <div className="adc-field">
        <label htmlFor={fieldId}>{isRequired ? messages.noteLabelRequired : messages.noteLabelOptional}</label>
        <textarea
          id={fieldId}
          rows={4}
          maxLength={NOTE_MAX_LENGTH}
          value={note}
          aria-invalid={hasTriedConfirm && isInvalid}
          aria-describedby={`${fieldId}-hint`}
          onChange={(event) => setNote(event.target.value)}
        />
        <p id={`${fieldId}-hint`} className="adc-hint">
          {hasTriedConfirm && isInvalid ? messages.noteInvalid : ''}{' '}
          <span>{format('noteCounter', { count: note.length, max: NOTE_MAX_LENGTH })}</span>
        </p>
      </div>
    </ActionDialog>
  )
}
