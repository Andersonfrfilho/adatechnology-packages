/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Ação em massa: cada item segue sozinho (um que falha não derruba os outros) e o resumo diz o que
 * falhou e por quê, item a item.
 */

export type BulkItemResult = {
  readonly id: string
  readonly label: string
  readonly isOk: boolean
  /** Motivo em linguagem clara, só nos que falharam. */
  readonly message?: string
}

export type BulkSummary = {
  readonly items: readonly BulkItemResult[]
  readonly succeededCount: number
  readonly failedCount: number
}

export type RunBulkParams = {
  readonly ids: readonly string[]
  readonly labelOf: (id: string) => string
  readonly action: (id: string) => Promise<unknown>
  readonly describeError: (error: unknown) => string
}

export async function runBulk(params: RunBulkParams): Promise<BulkSummary> {
  const settled = await Promise.allSettled(params.ids.map((id) => params.action(id)))
  const items = settled.map((result, index): BulkItemResult => {
    const id = params.ids[index] ?? ''
    const label = params.labelOf(id)
    return result.status === 'fulfilled'
      ? { id, label, isOk: true }
      : { id, label, isOk: false, message: params.describeError(result.reason) }
  })
  const succeededCount = items.filter((item) => item.isOk).length
  return { items, succeededCount, failedCount: items.length - succeededCount }
}
