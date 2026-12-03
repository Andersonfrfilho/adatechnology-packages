/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useId } from 'react'

export type FilterChipsProps<TValue extends string> = {
  readonly label: string
  readonly options: readonly { readonly value: TValue; readonly label: string }[]
  readonly selected: readonly TValue[]
  readonly onChange: (selected: TValue[]) => void
}

/** Filtro de seleção múltipla em botões alternáveis (sem `<select>` nativo), com rótulo em cima. */
export function FilterChips<TValue extends string>({ label, options, selected, onChange }: FilterChipsProps<TValue>) {
  const labelId = useId().replace(/:/g, '')
  function toggle(value: TValue): void {
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value])
  }
  return (
    <div className="apy-field apy-filter-group">
      <span className="apy-label" id={labelId}>
        {label}
      </span>
      <div className="apy-filter" role="group" aria-labelledby={labelId}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`apy-filter-chip${selected.includes(option.value) ? ' apy-filter-chip--on' : ''}`}
            aria-pressed={selected.includes(option.value)}
            onClick={() => toggle(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
