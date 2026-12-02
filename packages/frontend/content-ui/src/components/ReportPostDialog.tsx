/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Send } from 'lucide-react'
import { useId, useState } from 'react'

import { reportErrorMessageKey } from '../lib/communityAuthor'
import { useContentText } from '../providers/ContentProvider'
import type { ReportPostParams } from '../providers/types'
import { ActionDialog } from './ActionDialog'

const REASON_MIN = 3
const REASON_MAX = 300

export type ReportPostDialogProps = {
  readonly postId: string
  readonly onReport: (params: ReportPostParams) => Promise<void>
  readonly onSent: () => void
  readonly onClose: () => void
}

export function ReportPostDialog({ postId, onReport, onSent, onClose }: ReportPostDialogProps) {
  const { messages, format } = useContentText()
  const fieldId = useId()
  const [reason, setReason] = useState('')
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const trimmedLength = reason.trim().length
  const isInvalid = trimmedLength < REASON_MIN || trimmedLength > REASON_MAX

  async function handleConfirm(): Promise<void> {
    setHasTriedSubmit(true)
    if (isInvalid) return
    setIsBusy(true)
    setError(undefined)
    try {
      await onReport({ postId, reason: reason.trim() })
      onSent()
    } catch (reportError) {
      setError(messages[reportErrorMessageKey(reportError)])
      setIsBusy(false)
    }
  }

  return (
    <ActionDialog
      title={messages.reportDialogTitle}
      confirmLabel={messages.reportSubmit}
      confirmIcon={<Send aria-hidden="true" className="adc-icon" />}
      isBusy={isBusy}
      error={error}
      onConfirm={() => void handleConfirm()}
      onClose={onClose}
    >
      <div className="adc-field">
        <label htmlFor={fieldId}>{messages.reportReasonLabel}</label>
        <textarea
          id={fieldId}
          rows={4}
          maxLength={REASON_MAX}
          value={reason}
          aria-invalid={hasTriedSubmit && isInvalid}
          aria-describedby={`${fieldId}-hint`}
          onChange={(event) => setReason(event.target.value)}
        />
        <p id={`${fieldId}-hint`} className="adc-hint">
          {hasTriedSubmit && isInvalid ? messages.reportReasonInvalid : messages.reportReasonHint}{' '}
          <span>{format('reportCounter', { count: reason.length, max: REASON_MAX })}</span>
        </p>
      </div>
    </ActionDialog>
  )
}
