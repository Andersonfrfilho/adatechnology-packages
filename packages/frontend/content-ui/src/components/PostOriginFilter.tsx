/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PostOriginFilter as OriginFilter } from '@adatechnology/content-contracts'

import { useContentText } from '../providers/ContentProvider'
import { SegmentedControl } from './SegmentedControl'

export type PostOriginFilterProps = {
  readonly value: OriginFilter
  readonly onChange: (value: OriginFilter) => void
}

/** Todos / Da casa / Dos hóspedes — só existe com a moderação injetada. */
export function PostOriginFilter({ value, onChange }: PostOriginFilterProps) {
  const { messages } = useContentText()
  return (
    <div className="adc-origin-filter">
      <SegmentedControl
        label={messages.originFilterLabel}
        value={value}
        onChange={onChange}
        options={[
          { id: 'all', label: messages.originAll },
          { id: 'staff', label: messages.originStaff },
          { id: 'community', label: messages.originCommunity },
        ]}
      />
    </div>
  )
}
