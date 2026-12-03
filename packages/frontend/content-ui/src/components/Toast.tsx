/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { X } from 'lucide-react'

import type { ToastState } from '../hooks/useToast'
import { useContentText } from '../providers/ContentProvider'

export type ToastProps = {
  readonly toast: ToastState | undefined
  readonly onDismiss: () => void
}

/** Sucesso vira `status` (educado) e erro vira `alert` (interrompe): o leitor de tela anuncia os dois. */
export function Toast({ toast, onDismiss }: ToastProps) {
  const { messages } = useContentText()
  if (!toast) return null
  return (
    <div
      key={toast.id}
      className={`adc-toast adc-toast--${toast.kind}`}
      role={toast.kind === 'error' ? 'alert' : 'status'}
    >
      <span className="adc-toast__text">{toast.text}</span>
      <button
        type="button"
        className="adc-button adc-button--ghost adc-button--icon"
        aria-label={messages.close}
        onClick={onDismiss}
      >
        <X aria-hidden="true" className="adc-icon" />
      </button>
    </div>
  )
}
