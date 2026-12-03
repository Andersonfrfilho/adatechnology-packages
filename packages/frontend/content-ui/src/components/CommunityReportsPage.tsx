/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ReportStatus } from '@adatechnology/content-contracts'
import { ArrowLeft } from 'lucide-react'

import { useCommunityReports } from '../hooks/useCommunityReports'
import { useContentText } from '../providers/ContentProvider'
import { CommunityReportsList } from './CommunityReportsList'
import { ReportsPager } from './ReportsPager'
import { SegmentedControl } from './SegmentedControl'

export type CommunityReportsPageProps = {
  /** Abre o post denunciado (o host leva à revisão ou à página pública). */
  readonly onOpenPost: (postId: string) => void
  /** Título do post vira link para a revisão no painel (ex.: `/painel/novidades/<id>`). */
  readonly getPostAdminHref?: (postId: string) => string
  /** "Abrir no site": endereço público do post a partir do slug. */
  readonly getPostSiteHref?: (slug: string) => string
  readonly onClose?: () => void
}

export function CommunityReportsPage({
  onOpenPost,
  getPostAdminHref,
  getPostSiteHref,
  onClose,
}: CommunityReportsPageProps) {
  const { messages } = useContentText()
  const state = useCommunityReports()
  return (
    <section className="adc-root adc-reports">
      <header className="adc-toolbar">
        {onClose && (
          <button type="button" className="adc-button adc-button--ghost" onClick={onClose}>
            <ArrowLeft aria-hidden="true" className="adc-icon" />
            {messages.backToList}
          </button>
        )}
        <h2 className="adc-title">{messages.reportsTitle}</h2>
      </header>
      <SegmentedControl<ReportStatus>
        label={messages.reportsFilterLabel}
        value={state.status}
        onChange={state.changeStatus}
        options={[
          { id: 'open', label: messages.reportsFilterOpen },
          { id: 'resolved', label: messages.reportsFilterResolved },
        ]}
      />
      {state.error && (
        <p className="adc-error" role="alert">
          {state.error}
        </p>
      )}
      <CommunityReportsList
        state={state}
        onOpenPost={onOpenPost}
        {...(getPostAdminHref ? { getPostAdminHref } : {})}
        {...(getPostSiteHref ? { getPostSiteHref } : {})}
      />
      <ReportsPager page={state.page} totalPages={state.totalPages} onPage={state.setPage} />
    </section>
  )
}
