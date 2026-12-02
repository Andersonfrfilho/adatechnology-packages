/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'

import { useContentText } from '../providers/ContentProvider'

export type NumberStepperProps = {
  readonly label: string
  readonly value: number
  readonly min: number
  readonly max: number
  readonly onChange: (value: number) => void
}

/** Número inteiro com − e +, no lugar do `<input type="number">` nativo; digitar também vale e o valor é mantido no intervalo. */
export function NumberStepper({ label, value, min, max, onChange }: NumberStepperProps) {
  const { messages, format } = useContentText()
  const id = useId()
  const clamp = (next: number): number => Math.min(max, Math.max(min, next))

  function handleType(raw: string): void {
    const digits = raw.replace(/\D/g, '')
    if (digits) onChange(clamp(Number(digits)))
  }

  return (
    <div className="adc-field">
      <label htmlFor={id}>{label}</label>
      <div className="adc-stepper">
        <button
          type="button"
          className="adc-button adc-button--icon"
          aria-label={messages.stepperDecrease}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - 1))}
        >
          <Minus aria-hidden="true" className="adc-icon" />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          className="adc-stepper__value"
          value={String(value)}
          aria-describedby={`${id}-range`}
          onChange={(event) => handleType(event.target.value)}
        />
        <button
          type="button"
          className="adc-button adc-button--icon"
          aria-label={messages.stepperIncrease}
          disabled={value >= max}
          onClick={() => onChange(clamp(value + 1))}
        >
          <Plus aria-hidden="true" className="adc-icon" />
        </button>
      </div>
      <small id={`${id}-range`} className="adc-hint">
        {format('stepperRange', { min, max })}
      </small>
    </div>
  )
}
