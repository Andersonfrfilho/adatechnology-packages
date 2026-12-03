/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Pílula de categoria: cada status tem a sua cor (do host) e o texto nunca some.
 */

import { resolveStatus, statusClassName, useTimelineContext } from '../providers/TimelineContext'

export type StatusPillProps = {
  readonly statusKey: string
}

export function StatusPill({ statusKey }: StatusPillProps) {
  const { statuses } = useTimelineContext()
  const status = resolveStatus(statuses, statusKey)
  return (
    <span className={`rtl-pill ${statusClassName(status)}`}>
      <span className="rtl-pill-dot" aria-hidden="true" />
      {status.label}
    </span>
  )
}
