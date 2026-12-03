/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useCallback, useState } from 'react'

import { describeError } from '../lib/apiError'
import { runBulk, type BulkSummary } from '../lib/bulk'
import { usePaymentsContext } from '../providers/PaymentsProvider'

export type BulkRunController = {
  readonly isRunning: boolean
  /** Resumo da última rodada, até a pessoa fechar. */
  readonly summary: BulkSummary | undefined
  readonly run: (params: {
    readonly ids: readonly string[]
    readonly labelOf: (id: string) => string
    readonly action: (id: string) => Promise<unknown>
  }) => Promise<BulkSummary>
  readonly dismiss: () => void
}

export function useBulkRun(): BulkRunController {
  const { messages } = usePaymentsContext()
  const [isRunning, setIsRunning] = useState(false)
  const [summary, setSummary] = useState<BulkSummary>()

  const run = useCallback<BulkRunController['run']>(
    async (params) => {
      setIsRunning(true)
      try {
        const result = await runBulk({ ...params, describeError: (error) => describeError(messages, error) })
        setSummary(result)
        return result
      } finally {
        setIsRunning(false)
      }
    },
    [messages],
  )

  return { isRunning, summary, run, dismiss: useCallback(() => setSummary(undefined), []) }
}
