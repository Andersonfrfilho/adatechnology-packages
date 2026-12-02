/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Minus, Plus } from 'lucide-react'

import { useContentText } from '../providers/ContentProvider'

export type StepButtonProps = {
  readonly kind: 'decrease' | 'increase'
  readonly isDisabled: boolean
  readonly onClick: () => void
}

export function StepButton({ kind, isDisabled, onClick }: StepButtonProps) {
  const { messages } = useContentText()
  const Icon = kind === 'decrease' ? Minus : Plus
  return (
    <button
      type="button"
      className="adc-button adc-button--icon"
      aria-label={kind === 'decrease' ? messages.stepperDecrease : messages.stepperIncrease}
      disabled={isDisabled}
      onClick={onClick}
    >
      <Icon aria-hidden="true" className="adc-icon" />
    </button>
  )
}
