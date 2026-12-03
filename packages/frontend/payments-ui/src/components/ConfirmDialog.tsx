/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Confirmação no desenho do pacote (no lugar do `window.confirm` do navegador): foco no "Cancelar",
 * Esc fecha, Tab circula só dentro do diálogo, o foco volta ao botão que abriu.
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
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    function trapTab(event: KeyboardEvent): void {
      const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])')
      const first = buttons?.[0]
      const last = buttons?.[buttons.length - 1]
      if (!first || !last) return
      const active = document.activeElement
      if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      } else if (!dialogRef.current?.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onCancelRef.current()
      if (event.key === 'Tab') trapTab(event)
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
      opener?.focus()
    }
  }, [])

  return (
    <div className="apy-root apy-scrim" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <div
        ref={dialogRef}
        className="apy-dialog apy-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="apy-confirm-message"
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
