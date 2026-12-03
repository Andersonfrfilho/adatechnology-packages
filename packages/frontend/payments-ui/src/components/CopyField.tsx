/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Valor para copiar (Pix copia e cola, linha digitável, link): texto selecionável e botão com
 * retorno visível e anunciado ("Copiado"), inclusive quando a cópia falha.
 */

import { Check, Copy } from 'lucide-react'
import { useId } from 'react'

import { useCopyToClipboard } from '../hooks/useCopyToClipboard'
import { usePaymentsText } from '../providers/PaymentsProvider'

export type CopyFieldProps = {
  readonly label: string
  readonly value: string
  /** Rótulo do botão. Padrão: "Copiar". */
  readonly buttonLabel?: string
}

export function CopyField({ label, value, buttonLabel }: CopyFieldProps) {
  const { messages } = usePaymentsText()
  const { state, copy } = useCopyToClipboard()
  const id = useId().replace(/:/g, '')
  const Icon = state === 'copied' ? Check : Copy
  const feedback = state === 'copied' ? messages.copied : state === 'failed' ? messages.copyFailed : ''

  return (
    <div className="apy-copy-field">
      <span className="apy-label" id={`${id}-label`}>
        {label}
      </span>
      <div className="apy-copy-row">
        <code className="apy-copy-value" aria-labelledby={`${id}-label`}>
          {value}
        </code>
        <button
          type="button"
          className={`apy-button apy-button--ghost${state === 'copied' ? ' apy-button--done' : ''}`}
          onClick={() => void copy(value)}
        >
          <Icon aria-hidden="true" className="apy-icon" />
          <span>{state === 'copied' ? messages.copied : (buttonLabel ?? messages.copy)}</span>
        </button>
      </div>
      <p className={`apy-copy-feedback${state === 'failed' ? ' apy-error' : ''}`} role="status">
        {feedback}
      </p>
    </div>
  )
}
