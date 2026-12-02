/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityModeration } from '@adatechnology/content-contracts'
import { useId } from 'react'

import { useContentText } from '../providers/ContentProvider'
import { SegmentedControl } from './SegmentedControl'

export type ModerationModeFieldProps = {
  readonly value: CommunityModeration
  readonly onChange: (value: CommunityModeration) => void
}

/** Aprovar antes / Publicar direto, com a explicação do modo escolhido. */
export function ModerationModeField({ value, onChange }: ModerationModeFieldProps) {
  const { messages } = useContentText()
  const hintId = useId()
  return (
    <>
      <SegmentedControl<CommunityModeration>
        label={messages.settingsModeration}
        value={value}
        describedBy={hintId}
        onChange={onChange}
        options={[
          { id: 'before', label: messages.settingsModerationBefore },
          { id: 'after', label: messages.settingsModerationAfter },
        ]}
      />
      <p id={hintId} className="adc-hint">
        {value === 'after' ? messages.settingsModerationAfterHint : messages.settingsModerationBeforeHint}
      </p>
    </>
  )
}
