/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Roda o trabalho com no máximo `limit` itens em voo; o resultado volta na ordem da lista.
 */

export async function runWithConcurrency<TItem, TResult>(
  items: readonly TItem[],
  limit: number,
  worker: (item: TItem) => Promise<TResult>,
): Promise<TResult[]> {
  const results = new Array<TResult>(items.length)
  let nextIndex = 0

  async function drain(): Promise<void> {
    while (nextIndex < items.length) {
      const index = nextIndex
      nextIndex += 1
      results[index] = await worker(items[index] as TItem)
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, drain))
  return results
}
