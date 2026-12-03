/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ReportStatus } from '@adatechnology/content-contracts'
import { useState } from 'react'

import { useContentAdminApi, useContentText } from '../providers/ContentProvider'
import { useAsyncResource } from './useAsyncResource'
import { useToast } from './useToast'

const REPORTS_PAGE_SIZE = 20

function useResolveReport(onResolved: () => void) {
  const api = useContentAdminApi()
  const { messages } = useContentText()
  const [isBusy, setIsBusy] = useState(false)
  const toast = useToast()

  async function resolve(reportId: string): Promise<void> {
    setIsBusy(true)
    try {
      await api.resolveReport?.(reportId)
      toast.showSuccess(messages.toastReportResolved)
      onResolved()
    } catch {
      toast.showError(messages.reportsResolveError)
    } finally {
      setIsBusy(false)
    }
  }
  return { isBusy, toast, resolve }
}

export function useCommunityReports() {
  const api = useContentAdminApi()
  const [status, setStatus] = useState<ReportStatus>('open')
  const [page, setPage] = useState(1)
  const reports = useAsyncResource(
    () =>
      api.listReports ? api.listReports({ status, page, pageSize: REPORTS_PAGE_SIZE }) : Promise.resolve(undefined),
    `reports-${status}-${page}`,
  )
  const resolution = useResolveReport(reports.reload)

  return {
    ...resolution,
    reports,
    rows: reports.data?.data ?? [],
    totalPages: reports.data?.pagination.totalPages ?? 1,
    status,
    page,
    setPage,
    changeStatus: (next: ReportStatus) => {
      setStatus(next)
      setPage(1)
    },
  }
}
