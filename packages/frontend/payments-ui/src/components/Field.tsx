/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ReactNode } from 'react'

export type FieldProps = {
  readonly id: string
  readonly label: string
  readonly hint?: string
  readonly error?: string
  /** Recebe os atributos de acessibilidade que o controle precisa (`aria-invalid`, `aria-describedby`). */
  readonly children: (aria: { 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode
}

/** Rótulo em cima, dica e erro ancorados no campo. */
export function Field({ id, label, hint, error, children }: FieldProps) {
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined
  return (
    <div className={`apy-field${error ? ' apy-field--invalid' : ''}`} data-field={id}>
      <label className="apy-label" htmlFor={id}>
        {label}
      </label>
      {children({ 'aria-invalid': Boolean(error), 'aria-describedby': describedBy })}
      {hint ? (
        <p className="apy-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="apy-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
