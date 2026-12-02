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

const ARROW_STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

function nextRadioIndex(key: string, index: number, length: number): number | undefined {
  const step = ARROW_STEPS[key]
  return step === undefined ? undefined : (index + step + length) % length
}

function SegmentedOptionButton(props: {
  readonly label: string
  readonly isSelected: boolean
  readonly onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.isSelected}
      tabIndex={props.isSelected ? 0 : -1}
      className="adc-segmented__option"
      onClick={props.onSelect}
    >
      {props.label}
    </button>
  )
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
    const nextIndex = nextRadioIndex(
      event.key,
      options.findIndex((option) => option.id === value),
      options.length,
    )
    const next = nextIndex === undefined ? undefined : options[nextIndex]
    if (nextIndex === undefined || !next) return
    event.preventDefault()
    onChange(next.id)
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[nextIndex]?.focus()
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
          <SegmentedOptionButton
            key={option.id}
            label={option.label}
            isSelected={option.id === value}
            onSelect={() => onChange(option.id)}
          />
        ))}
      </div>
    </div>
  )
}
