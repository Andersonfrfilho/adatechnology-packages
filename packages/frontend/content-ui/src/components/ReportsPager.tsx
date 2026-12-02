/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useContentText } from '../providers/ContentProvider'

export type ReportsPagerProps = {
  readonly page: number
  readonly totalPages: number
  readonly onPage: (page: number) => void
}

export function ReportsPager({ page, totalPages, onPage }: ReportsPagerProps) {
  const { messages } = useContentText()
  if (totalPages <= 1) return null
  return (
    <div className="adc-reports__pager">
      <button type="button" className="adc-button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {messages.reportsPrevious}
      </button>
      <button type="button" className="adc-button" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        {messages.reportsNext}
      </button>
    </div>
  )
}
