/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityModeration, ContentSettings } from '@adatechnology/content-contracts'
import { ArrowLeft, Save } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { useAsyncResource } from '../hooks/useAsyncResource'
import { useContentAdminApi, useContentText } from '../providers/ContentProvider'
import { NumberStepper } from './NumberStepper'
import { SegmentedControl } from './SegmentedControl'

export const DAILY_LIMIT_RANGE = { min: 1, max: 50 } as const
export const MAX_IMAGES_RANGE = { min: 1, max: 30 } as const

export type CommunitySettingsPanelProps = {
  readonly onClose?: () => void
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** "Posts dos hóspedes": modo de moderação, limite diário e fotos por post. */
export function CommunitySettingsPanel({ onClose }: CommunitySettingsPanelProps) {
  const api = useContentAdminApi()
  const { messages } = useContentText()
  const hintId = useId()
  const loaded = useAsyncResource<ContentSettings | undefined>(
    () => (api.getSettings ? api.getSettings() : Promise.resolve(undefined)),
    'community-settings',
  )
  const [draft, setDraft] = useState<ContentSettings | undefined>()
  const [saveState, setSaveState] = useState<SaveState>('idle')

  useEffect(() => setDraft(loaded.data), [loaded.data])

  function update(patch: Partial<ContentSettings>): void {
    setDraft((current) => (current ? { ...current, ...patch } : current))
    setSaveState('idle')
  }

  async function handleSave(): Promise<void> {
    if (!draft || !api.updateSettings) return
    setSaveState('saving')
    try {
      setDraft(await api.updateSettings(draft))
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }

  const moderationHint =
    draft?.communityModeration === 'after'
      ? messages.settingsModerationAfterHint
      : messages.settingsModerationBeforeHint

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
      {loaded.error !== undefined && !loaded.isLoading ? (
        <div className="adc-state adc-state--error" role="alert">
          {messages.settingsLoadError}
          <button type="button" className="adc-button" onClick={loaded.reload}>
            {messages.retry}
          </button>
        </div>
      ) : !draft ? (
        <p className="adc-state" role="status">
          {messages.loading}
        </p>
      ) : (
        <form
          className="adc-settings__form"
          onSubmit={(event) => {
            event.preventDefault()
            void handleSave()
          }}
        >
          <SegmentedControl<CommunityModeration>
            label={messages.settingsModeration}
            value={draft.communityModeration}
            describedBy={hintId}
            onChange={(value) => update({ communityModeration: value })}
            options={[
              { id: 'before', label: messages.settingsModerationBefore },
              { id: 'after', label: messages.settingsModerationAfter },
            ]}
          />
          <p id={hintId} className="adc-hint">
            {moderationHint}
          </p>
          <NumberStepper
            label={messages.settingsDailyLimit}
            value={draft.communityDailyLimit}
            {...DAILY_LIMIT_RANGE}
            onChange={(value) => update({ communityDailyLimit: value })}
          />
          <NumberStepper
            label={messages.settingsMaxImages}
            value={draft.maxImagesPerPost}
            {...MAX_IMAGES_RANGE}
            onChange={(value) => update({ maxImagesPerPost: value })}
          />
          <div>
            <button type="submit" className="adc-button adc-button--primary" disabled={saveState === 'saving'}>
              <Save aria-hidden="true" className="adc-icon" />
              {saveState === 'saving' ? messages.saving : messages.settingsSave}
            </button>
          </div>
          {saveState === 'saved' && (
            <p className="adc-success" role="status">
              {messages.settingsSaved}
            </p>
          )}
          {saveState === 'error' && (
            <p className="adc-error" role="alert">
              {messages.settingsSaveError}
            </p>
          )}
        </form>
      )}
    </section>
  )
}
