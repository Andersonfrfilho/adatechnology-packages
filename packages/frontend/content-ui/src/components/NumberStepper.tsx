/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useId } from 'react'

import { useContentText } from '../providers/ContentProvider'
import { StepButton } from './StepButton'

export type NumberStepperProps = {
  readonly label: string
  readonly value: number
  readonly min: number
  readonly max: number
  readonly onChange: (value: number) => void
}

/** Número inteiro com − e +, no lugar do `<input type="number">` nativo; digitar também vale e o valor é mantido no intervalo. */
export function NumberStepper({ label, value, min, max, onChange }: NumberStepperProps) {
  const { format } = useContentText()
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
        <StepButton kind="decrease" isDisabled={value <= min} onClick={() => onChange(clamp(value - 1))} />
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
        <StepButton kind="increase" isDisabled={value >= max} onClick={() => onChange(clamp(value + 1))} />
      </div>
      <small id={`${id}-range`} className="adc-hint">
        {format('stepperRange', { min, max })}
      </small>
    </div>
  )
}
