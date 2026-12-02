/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { BulkModerationAction } from '@adatechnology/content-contracts'
import { useState } from 'react'

import { summarizeBulkResult } from '../lib/bulkSummary'
import { useContentAdminApi, useContentText } from '../providers/ContentProvider'

/** Um pedido de lote por ação; o resultado vira o resumo por item ("3 aprovados, 1 falhou: motivo"). */
export function useBulkModeration(params: { readonly ids: readonly string[]; readonly onDone: () => void }) {
  const api = useContentAdminApi()
  const text = useContentText()
  const [isBusy, setIsBusy] = useState(false)
  const [summary, setSummary] = useState<string | undefined>()

  async function run(action: BulkModerationAction, note?: string): Promise<void> {
    if (!api.moderatePosts) return
    setIsBusy(true)
    try {
      const result = await api.moderatePosts({ action, ids: params.ids, ...(note ? { note } : {}) })
      setSummary(summarizeBulkResult(result, action, text))
    } catch {
      setSummary(text.messages.reviewActionError)
    }
    setIsBusy(false)
    params.onDone()
  }
  return { isBusy, summary, run }
}
