/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useId, type KeyboardEvent } from 'react'

export type SegmentedOption<TValue extends string> = {
  readonly id: TValue
  readonly label: string
}

export type SegmentedControlProps<TValue extends string> = {
  readonly label: string
  readonly value: TValue
  readonly options: readonly SegmentedOption<TValue>[]
  readonly onChange: (value: TValue) => void
  /** Texto de apoio ligado ao grupo (`aria-describedby`). */
  readonly describedBy?: string
}

/** Escolha de uma opção entre poucas, em botões — o visual não depende do `<input type="radio">` do navegador. */
export function SegmentedControl<TValue extends string>({
  label,
  value,
  options,
  onChange,
  describedBy,
}: SegmentedControlProps<TValue>) {
  const labelId = useId()

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0) return
    event.preventDefault()
    const index = options.findIndex((option) => option.id === value)
    const next = options[(index + step + options.length) % options.length]
    if (!next) return
    onChange(next.id)
    const buttons = event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')
    buttons[options.indexOf(next)]?.focus()
  }

  return (
    <div className="adc-field">
      <span className="adc-label" id={labelId}>
        {label}
      </span>
      <div
        className="adc-segmented"
        role="radiogroup"
        aria-labelledby={labelId}
        {...(describedBy ? { 'aria-describedby': describedBy } : {})}
        onKeyDown={handleKeyDown}
      >
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={option.id === value}
            tabIndex={option.id === value ? 0 : -1}
            className="adc-segmented__option"
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
