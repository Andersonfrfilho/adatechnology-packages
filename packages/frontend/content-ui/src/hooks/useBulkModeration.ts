/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { BulkModerationAction } from '@adatechnology/content-contracts'
import { useState } from 'react'

import { summarizeBulkResult } from '../lib/bulkSummary'
import { useContentAdminApi, useContentText } from '../providers/ContentProvider'

/** Um pedido de lote por ação; o resultado vira o resumo por item ("3 aprovados, 1 falhou: motivo"). */
export function useBulkModeration(params: {
  readonly ids: readonly string[]
  /** `updatedAt` lido na lista, por id: o servidor recusa (409) o que mudou desde então. */
  readonly expectedUpdatedAt?: Readonly<Record<string, string>>
  /** Título por id, para o resumo dizer quais posts falharam. */
  readonly titlesById?: Readonly<Record<string, string>>
  readonly onDone: () => void
}) {
  const api = useContentAdminApi()
  const text = useContentText()
  const [isBusy, setIsBusy] = useState(false)
  const [summary, setSummary] = useState<string | undefined>()

  async function run(action: BulkModerationAction, note?: string): Promise<void> {
    if (!api.moderatePosts) return
    setIsBusy(true)
    try {
      const result = await api.moderatePosts({
        action,
        ids: params.ids,
        ...(note ? { note } : {}),
        ...(params.expectedUpdatedAt ? { expectedUpdatedAt: params.expectedUpdatedAt } : {}),
      })
      setSummary(summarizeBulkResult(result, action, text, params.titlesById))
    } catch {
      setSummary(text.messages.reviewActionError)
    }
    setIsBusy(false)
    params.onDone()
  }
  return { isBusy, summary, run }
}
