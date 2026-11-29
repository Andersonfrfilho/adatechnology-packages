/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export type SwitchProps = {
  readonly isOn: boolean
  readonly label: string
  readonly onChange: (isOn: boolean) => void
  readonly isDisabled?: boolean
  /** Visible text next to the track; default: only `label` for screen readers. */
  readonly stateText?: string
}

export function Switch({ isOn, label, onChange, isDisabled, stateText }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={label}
      disabled={isDisabled}
      className={`alh-switch${isOn ? ' alh-switch--on' : ''}`}
      onClick={() => onChange(!isOn)}
    >
      <span className="alh-switch-track" aria-hidden="true">
        <span className="alh-switch-thumb" />
      </span>
      {stateText ? <span className="alh-switch-text">{stateText}</span> : null}
    </button>
  )
}
