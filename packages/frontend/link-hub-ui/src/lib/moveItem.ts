/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

/** New array with the item at `from` moved to `to`; out-of-range indexes return the same order. */
export function moveItem<TItem>(params: {
  readonly items: readonly TItem[]
  readonly from: number
  readonly to: number
}): TItem[] {
  const { items, from, to } = params
  const copy = [...items]
  if (from < 0 || from >= copy.length || to < 0 || to >= copy.length || from === to) return copy
  const [moved] = copy.splice(from, 1)
  if (moved !== undefined) copy.splice(to, 0, moved)
  return copy
}
