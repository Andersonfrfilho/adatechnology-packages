/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Confirmação no desenho do pacote (no lugar do `window.confirm` do navegador): foco no "Cancelar",
 * Esc fecha, o foco volta ao botão que abriu.
 */

import { useEffect, useRef } from 'react'

import { usePaymentsText } from '../providers/PaymentsProvider'

export type ConfirmDialogProps = {
  readonly message: string
  readonly confirmLabel?: string
  readonly cancelLabel?: string
  readonly isDanger?: boolean
  readonly onConfirm: () => void
  readonly onCancel: () => void
}

export function ConfirmDialog({
  message,
  confirmLabel,
  cancelLabel,
  isDanger,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { messages } = usePaymentsText()
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
      opener?.focus()
    }
  }, [onCancel])

  return (
    <div className="apy-root apy-scrim" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <div
        className="apy-dialog apy-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-describedby="apy-confirm-message"
      >
        <p id="apy-confirm-message">{message}</p>
        <div className="apy-form-actions">
          <button type="button" className="apy-button apy-button--ghost" ref={cancelRef} onClick={onCancel}>
            {cancelLabel ?? messages.cancel}
          </button>
          <button
            type="button"
            className={`apy-button${isDanger ? ' apy-button--danger-solid' : ''}`}
            onClick={onConfirm}
          >
            {confirmLabel ?? messages.confirm}
          </button>
        </div>
      </div>
    </div>
  )
}
