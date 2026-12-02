/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Settings, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

import { useContentAdminApi, useContentText } from '../providers/ContentProvider'

export type CommunityAdminNavProps = {
  readonly onOpenSettings: () => void
  readonly onOpenReports: () => void
}

/** Atalhos de moderação acima da lista. Sem as portas no host, não renderiza nada. */
export function CommunityAdminNav({ onOpenSettings, onOpenReports }: CommunityAdminNavProps): ReactNode {
  const api = useContentAdminApi()
  const { messages } = useContentText()
  const hasSettings = Boolean(api.getSettings)
  const hasReports = Boolean(api.listReports)
  if (!hasSettings && !hasReports) return null
  return (
    <nav className="adc-root adc-moderation-nav" aria-label={messages.moderationNav}>
      {hasSettings && (
        <button type="button" className="adc-button" onClick={onOpenSettings}>
          <Settings aria-hidden="true" className="adc-icon" />
          {messages.settingsOpen}
        </button>
      )}
      {hasReports && (
        <button type="button" className="adc-button" onClick={onOpenReports}>
          <TriangleAlert aria-hidden="true" className="adc-icon" />
          {messages.reportsOpen}
        </button>
      )}
    </nav>
  )
}
