/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useContentText } from '../providers/ContentProvider'
import type { useCommunityReports } from '../hooks/useCommunityReports'
import { CommunityReportRow } from './CommunityReportRow'

export type CommunityReportsListProps = {
  readonly state: ReturnType<typeof useCommunityReports>
  readonly onOpenPost: (postId: string) => void
  readonly getPostAdminHref?: (postId: string) => string
  readonly getPostSiteHref?: (slug: string) => string
}

/** Carregando, erro, vazio ou a lista — o corpo da página de denúncias. */
export function CommunityReportsList({
  state,
  onOpenPost,
  getPostAdminHref,
  getPostSiteHref,
}: CommunityReportsListProps) {
  const { messages } = useContentText()
  const { reports, rows } = state
  if (reports.error !== undefined && !reports.isLoading) {
    return (
      <div className="adc-state adc-state--error" role="alert">
        {messages.loadError}
        <button type="button" className="adc-button" onClick={reports.reload}>
          {messages.retry}
        </button>
      </div>
    )
  }
  if (reports.isLoading && !reports.data) {
    return (
      <p className="adc-state" role="status">
        {messages.loading}
      </p>
    )
  }
  if (rows.length === 0) return <p className="adc-state">{messages.reportsEmpty}</p>
  return (
    <ul className="adc-reports__list">
      {rows.map((report) => (
        <CommunityReportRow
          key={report.id}
          report={report}
          isBusy={state.isBusy}
          {...(getPostAdminHref ? { adminHref: getPostAdminHref(report.postId) } : {})}
          {...(getPostSiteHref ? { siteHref: getPostSiteHref(report.post.slug) } : {})}
          onOpenPost={onOpenPost}
          onResolve={(id) => void state.resolve(id)}
        />
      ))}
    </ul>
  )
}
