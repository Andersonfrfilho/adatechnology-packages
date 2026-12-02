/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PostReport } from '@adatechnology/content-contracts'
import { CircleCheck, ExternalLink } from 'lucide-react'

import { formatPostDate } from '../lib/format'
import { useContentText } from '../providers/ContentProvider'

export type CommunityReportRowProps = {
  readonly report: PostReport
  readonly isBusy: boolean
  readonly onOpenPost: (postId: string) => void
  readonly onResolve: (reportId: string) => void
}

/** Uma denúncia: motivo, data, link para o post e "Marcar como resolvida" (sem identidade de quem denunciou). */
export function CommunityReportRow({ report, isBusy, onOpenPost, onResolve }: CommunityReportRowProps) {
  const { messages, locale, format } = useContentText()
  const isResolved = report.resolvedAt !== null
  return (
    <li className="adc-report">
      <div className="adc-report__main">
        <p className="adc-report__reason">{report.reason}</p>
        <p className="adc-muted">
          {format('reportsReceivedOn', { date: formatPostDate(report.createdAt, locale, true) })}
        </p>
      </div>
      <div className="adc-report__actions">
        <button type="button" className="adc-button adc-button--compact" onClick={() => onOpenPost(report.postId)}>
          <ExternalLink aria-hidden="true" className="adc-icon" />
          {messages.reportsOpenPost}
        </button>
        {isResolved ? (
          <span className="adc-badge adc-chip--published">
            <CircleCheck aria-hidden="true" className="adc-icon" />
            {messages.reportsResolved}
          </span>
        ) : (
          <button
            type="button"
            className="adc-button adc-button--compact"
            disabled={isBusy}
            onClick={() => onResolve(report.id)}
          >
            <CircleCheck aria-hidden="true" className="adc-icon" />
            {messages.reportsResolve}
          </button>
        )}
      </div>
    </li>
  )
}
