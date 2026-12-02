/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { ArrowLeft } from 'lucide-react'

import { useCommunitySettings } from '../hooks/useCommunitySettings'
import { useContentText } from '../providers/ContentProvider'
import { CommunitySettingsForm } from './CommunitySettingsForm'

export { DAILY_LIMIT_RANGE, MAX_IMAGES_RANGE } from './CommunitySettingsForm'

export type CommunitySettingsPanelProps = {
  readonly onClose?: () => void
}

/** "Posts dos hóspedes": modo de moderação, limite diário e fotos por post. */
export function CommunitySettingsPanel({ onClose }: CommunitySettingsPanelProps) {
  const { messages } = useContentText()
  const settings = useCommunitySettings()
  return (
    <section className="adc-root adc-settings">
      <header className="adc-toolbar">
        {onClose && (
          <button type="button" className="adc-button adc-button--ghost" onClick={onClose}>
            <ArrowLeft aria-hidden="true" className="adc-icon" />
            {messages.backToList}
          </button>
        )}
        <h2 className="adc-title">{messages.settingsTitle}</h2>
      </header>
      {settings.loadError !== undefined && !settings.isLoading ? (
        <div className="adc-state adc-state--error" role="alert">
          {messages.settingsLoadError}
          <button type="button" className="adc-button" onClick={settings.reload}>
            {messages.retry}
          </button>
        </div>
      ) : !settings.draft ? (
        <p className="adc-state" role="status">
          {messages.loading}
        </p>
      ) : (
        <CommunitySettingsForm
          settings={settings.draft}
          saveState={settings.saveState}
          onChange={settings.update}
          onSave={() => void settings.save()}
        />
      )}
    </section>
  )
}
