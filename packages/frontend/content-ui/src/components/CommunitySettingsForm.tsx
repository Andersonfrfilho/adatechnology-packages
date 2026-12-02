/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ContentSettings } from '@adatechnology/content-contracts'
import { Save } from 'lucide-react'

import type { SettingsSaveState } from '../hooks/useCommunitySettings'
import { useContentText } from '../providers/ContentProvider'
import { NumberStepper } from './NumberStepper'
import { ModerationModeField } from './ModerationModeField'
import { SettingsFeedback } from './SettingsFeedback'

export const DAILY_LIMIT_RANGE = { min: 1, max: 50 } as const
export const MAX_IMAGES_RANGE = { min: 1, max: 30 } as const

export type CommunitySettingsFormProps = {
  readonly settings: ContentSettings
  readonly saveState: SettingsSaveState
  readonly onChange: (patch: Partial<ContentSettings>) => void
  readonly onSave: () => void
}

export function CommunitySettingsForm({ settings, saveState, onChange, onSave }: CommunitySettingsFormProps) {
  const { messages } = useContentText()
  return (
    <form
      className="adc-settings__form"
      onSubmit={(event) => {
        event.preventDefault()
        onSave()
      }}
    >
      <ModerationModeField
        value={settings.communityModeration}
        onChange={(value) => onChange({ communityModeration: value })}
      />
      <NumberStepper
        label={messages.settingsDailyLimit}
        value={settings.communityDailyLimit}
        {...DAILY_LIMIT_RANGE}
        onChange={(value) => onChange({ communityDailyLimit: value })}
      />
      <NumberStepper
        label={messages.settingsMaxImages}
        value={settings.maxImagesPerPost}
        {...MAX_IMAGES_RANGE}
        onChange={(value) => onChange({ maxImagesPerPost: value })}
      />
      <div>
        <button type="submit" className="adc-button adc-button--primary" disabled={saveState === 'saving'}>
          <Save aria-hidden="true" className="adc-icon" />
          {saveState === 'saving' ? messages.saving : messages.settingsSave}
        </button>
      </div>
      <SettingsFeedback saveState={saveState} />
    </form>
  )
}
