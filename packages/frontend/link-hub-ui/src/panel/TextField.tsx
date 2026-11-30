/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useId } from 'react'

export type TextFieldProps = {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly hint?: string
  readonly error?: string
  readonly maxLength?: number
  readonly placeholder?: string
  readonly inputMode?: 'text' | 'url'
  readonly lang?: string
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  error,
  maxLength,
  placeholder,
  inputMode,
  lang,
}: TextFieldProps) {
  const id = useId()
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ')
  return (
    <div className={`alh-field${error ? ' alh-field--error' : ''}`}>
      <label htmlFor={id} className="alh-field-label">
        {label}
      </label>
      <input
        id={id}
        className="alh-input"
        type="text"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        inputMode={inputMode}
        lang={lang}
        spellCheck={inputMode !== 'url'}
        autoCapitalize={inputMode === 'url' ? 'off' : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? (
        <p id={`${id}-hint`} className="alh-field-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="alh-field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
