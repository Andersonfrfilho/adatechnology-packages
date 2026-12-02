/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ReportStatus } from '@adatechnology/content-contracts'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'

import { useAsyncResource } from '../hooks/useAsyncResource'
import { useContentAdminApi, useContentText } from '../providers/ContentProvider'
import { CommunityReportRow } from './CommunityReportRow'
import { SegmentedControl } from './SegmentedControl'

const REPORTS_PAGE_SIZE = 20

export type CommunityReportsPageProps = {
  /** Abre o post denunciado (o host leva à revisão ou à página pública). */
  readonly onOpenPost: (postId: string) => void
  readonly onClose?: () => void
}

export function CommunityReportsPage({ onOpenPost, onClose }: CommunityReportsPageProps) {
  const api = useContentAdminApi()
  const { messages } = useContentText()
  const [status, setStatus] = useState<ReportStatus>('open')
  const [page, setPage] = useState(1)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const reports = useAsyncResource(
    () =>
      api.listReports ? api.listReports({ status, page, pageSize: REPORTS_PAGE_SIZE }) : Promise.resolve(undefined),
    `reports-${status}-${page}`,
  )
  const rows = reports.data?.data ?? []
  const totalPages = reports.data?.pagination.totalPages ?? 1

  async function handleResolve(reportId: string): Promise<void> {
    setIsBusy(true)
    setError(undefined)
    try {
      await api.resolveReport?.(reportId)
      reports.reload()
    } catch {
      setError(messages.reportsResolveError)
    } finally {
      setIsBusy(false)
    }
  }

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
        value={status}
        onChange={(next) => {
          setStatus(next)
          setPage(1)
        }}
        options={[
          { id: 'open', label: messages.reportsFilterOpen },
          { id: 'resolved', label: messages.reportsFilterResolved },
        ]}
      />
      {error && (
        <p className="adc-error" role="alert">
          {error}
        </p>
      )}
      {reports.error !== undefined && !reports.isLoading ? (
        <div className="adc-state adc-state--error" role="alert">
          {messages.loadError}
          <button type="button" className="adc-button" onClick={reports.reload}>
            {messages.retry}
          </button>
        </div>
      ) : reports.isLoading && !reports.data ? (
        <p className="adc-state" role="status">
          {messages.loading}
        </p>
      ) : rows.length === 0 ? (
        <p className="adc-state">{messages.reportsEmpty}</p>
      ) : (
        <ul className="adc-reports__list">
          {rows.map((report) => (
            <CommunityReportRow
              key={report.id}
              report={report}
              isBusy={isBusy}
              onOpenPost={onOpenPost}
              onResolve={(id) => void handleResolve(id)}
            />
          ))}
        </ul>
      )}
      {totalPages > 1 && (
        <div className="adc-reports__pager">
          <button type="button" className="adc-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {messages.reportsPrevious}
          </button>
          <button type="button" className="adc-button" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            {messages.reportsNext}
          </button>
        </div>
      )}
    </section>
  )
}
