/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Controles de formulário sobre o `Field`: texto, área e moeda com máscara de centavos.
 */

import { formatCentsInput, parseCentsInput } from '../lib/format'
import { Field } from './Field'

type BaseProps = { readonly id: string; readonly label: string; readonly hint?: string; readonly error?: string }

const optional = (hint?: string, error?: string) => ({ ...(hint ? { hint } : {}), ...(error ? { error } : {}) })

export function TextControl(
  props: BaseProps & {
    readonly value: string
    readonly onChange: (value: string) => void
    readonly type?: 'text' | 'password'
    readonly placeholder?: string
    readonly isSecret?: boolean
  },
) {
  return (
    <Field id={props.id} label={props.label} {...optional(props.hint, props.error)}>
      {(aria) => (
        <input
          {...aria}
          className="apy-input"
          id={props.id}
          type={props.isSecret ? 'password' : (props.type ?? 'text')}
          value={props.value}
          placeholder={props.placeholder}
          autoComplete={props.isSecret ? 'new-password' : 'off'}
          spellCheck={false}
          onChange={(event) => props.onChange(event.target.value)}
        />
      )}
    </Field>
  )
}

export function TextAreaControl(
  props: BaseProps & { readonly value: string; readonly onChange: (value: string) => void; readonly rows?: number },
) {
  return (
    <Field id={props.id} label={props.label} {...optional(props.hint, props.error)}>
      {(aria) => (
        <textarea
          {...aria}
          className="apy-input apy-textarea"
          id={props.id}
          rows={props.rows ?? 3}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
        />
      )}
    </Field>
  )
}

/** Moeda: os dígitos digitados são centavos, a máscara "1.234,56" aparece enquanto digita. */
export function MoneyControl(
  props: BaseProps & { readonly value: number | null; readonly onChange: (value: number | null) => void },
) {
  return (
    <Field id={props.id} label={props.label} {...optional(props.hint, props.error)}>
      {(aria) => (
        <input
          {...aria}
          className="apy-input apy-number-input"
          id={props.id}
          inputMode="numeric"
          value={formatCentsInput(props.value)}
          onChange={(event) => props.onChange(parseCentsInput(event.target.value))}
        />
      )}
    </Field>
  )
}
