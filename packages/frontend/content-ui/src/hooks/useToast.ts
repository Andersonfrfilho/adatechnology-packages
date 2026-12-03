/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useEffect, useState } from 'react'

export type ToastKind = 'success' | 'error'
export type ToastState = { readonly id: number; readonly kind: ToastKind; readonly text: string }

const SUCCESS_VISIBLE_MS = 5000

/** Aviso de ação: sucesso some sozinho; erro fica até ser fechado (quem leu a falha não perde o motivo). */
export function useToast() {
  const [toast, setToast] = useState<ToastState | undefined>()

  useEffect(() => {
    if (toast?.kind !== 'success') return
    const timer = window.setTimeout(() => setToast(undefined), SUCCESS_VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [toast])

  const show = (kind: ToastKind, text: string): void =>
    setToast((current) => ({ id: (current?.id ?? 0) + 1, kind, text }))
  return {
    toast,
    showSuccess: (text: string) => show('success', text),
    showError: (text: string) => show('error', text),
    dismiss: () => setToast(undefined),
  }
}
