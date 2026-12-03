/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Ação em massa: cada item segue sozinho (um que falha não derruba os outros) e o resumo diz o que
 * falhou e por quê, item a item.
 */

/** Quantas ações rodam ao mesmo tempo: lote grande não derruba o servidor nem o provedor. */
export const BULK_CONCURRENCY = 5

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
  const items: BulkItemResult[] = new Array(params.ids.length)
  let nextIndex = 0
  async function worker(): Promise<void> {
    while (nextIndex < params.ids.length) {
      const index = nextIndex++
      const id = params.ids[index] ?? ''
      const label = params.labelOf(id)
      try {
        await params.action(id)
        items[index] = { id, label, isOk: true }
      } catch (error) {
        items[index] = { id, label, isOk: false, message: params.describeError(error) }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(BULK_CONCURRENCY, params.ids.length) }, worker))
  const succeededCount = items.filter((item) => item.isOk).length
  return { items, succeededCount, failedCount: items.length - succeededCount }
}
