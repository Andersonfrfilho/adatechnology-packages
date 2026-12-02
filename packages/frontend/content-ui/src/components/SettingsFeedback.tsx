/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { SettingsSaveState } from '../hooks/useCommunitySettings'
import { useContentText } from '../providers/ContentProvider'

export type SettingsFeedbackProps = {
  readonly saveState: SettingsSaveState
}

export function SettingsFeedback({ saveState }: SettingsFeedbackProps) {
  const { messages } = useContentText()
  if (saveState === 'saved') {
    return (
      <p className="adc-success" role="status">
        {messages.settingsSaved}
      </p>
    )
  }
  if (saveState !== 'error') return null
  return (
    <p className="adc-error" role="alert">
      {messages.settingsSaveError}
    </p>
  )
}
