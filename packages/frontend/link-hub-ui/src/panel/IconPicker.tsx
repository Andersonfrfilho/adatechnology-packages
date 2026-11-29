/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { LINK_ICONS, type LinkIcon } from '@adatechnology/link-hub-contracts'
import { useRef, type KeyboardEvent } from 'react'

import { LinkIconGlyph } from '../icons/LinkIconGlyph'

export type IconPickerProps = {
  readonly value: LinkIcon
  readonly labels: Readonly<Record<LinkIcon, string>>
  readonly groupLabel: string
  readonly onChange: (icon: LinkIcon) => void
}

const ARROW_STEP: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** Radio group of icon buttons (arrow keys move the choice), with the name under each icon. */
export function IconPicker({ value, labels, groupLabel, onChange }: IconPickerProps) {
  const groupRef = useRef<HTMLDivElement>(null)

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = ARROW_STEP[event.key]
    if (step === undefined) return
    event.preventDefault()
    const index = LINK_ICONS.indexOf(value)
    const next = LINK_ICONS[(index + step + LINK_ICONS.length) % LINK_ICONS.length] ?? value
    onChange(next)
    groupRef.current?.querySelector<HTMLButtonElement>(`[data-icon="${next}"]`)?.focus()
  }

  return (
    <div ref={groupRef} role="radiogroup" aria-label={groupLabel} className="alh-icon-picker" onKeyDown={handleKeyDown}>
      {LINK_ICONS.map((icon) => (
        <button
          key={icon}
          type="button"
          role="radio"
          aria-checked={icon === value}
          tabIndex={icon === value ? 0 : -1}
          data-icon={icon}
          className={`alh-icon-option${icon === value ? ' alh-icon-option--selected' : ''}`}
          onClick={() => onChange(icon)}
        >
          <LinkIconGlyph icon={icon} size={20} />
          <span>{labels[icon]}</span>
        </button>
      ))}
    </div>
  )
}
