/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Funções puras de layout: recorte no período visível, faixas (lanes) sem sobreposição e agrupamento.
 */

import type { TimelineDayMarker, TimelineItem, TimelineRange, TimelineResource } from '../types/timeline.types'
import { isValidIsoDate, toDayNumber } from './dates'

export type ClippedItem = {
  readonly item: TimelineItem
  /** Coluna (0 = primeiro dia visível) onde a barra começa. */
  readonly startIndex: number
  /** Coluna exclusiva onde a barra termina. */
  readonly endIndex: number
  readonly isClippedStart: boolean
  readonly isClippedEnd: boolean
}

export type PositionedBar = ClippedItem & { readonly lane: number }

export type TimelineRow = {
  readonly resource: TimelineResource
  readonly bars: readonly PositionedBar[]
  readonly laneCount: number
}

export type ResourceSection = {
  readonly group: string | undefined
  readonly rows: readonly TimelineRow[]
}

export type DayListEntry = {
  readonly item: TimelineItem
  readonly resourceLabel: string
  readonly isStart: boolean
}

export type DayListSection = {
  readonly date: string
  readonly markers: readonly TimelineDayMarker[]
  readonly entries: readonly DayListEntry[]
}

const hasValidDates = (item: TimelineItem): boolean => isValidIsoDate(item.start) && isValidIsoDate(item.end)

/** Item com `end <= start` ocupa um dia. Fora do período ou com data inválida: `undefined`. */
export function clipItem(item: TimelineItem, range: TimelineRange): ClippedItem | undefined {
  if (!hasValidDates(item)) return undefined
  const rangeStart = toDayNumber(range.start)
  const rangeEnd = toDayNumber(range.end)
  const start = toDayNumber(item.start)
  const end = Math.max(toDayNumber(item.end), start + 1)
  if (end <= rangeStart || start >= rangeEnd) return undefined
  return {
    item,
    startIndex: Math.max(start, rangeStart) - rangeStart,
    endIndex: Math.min(end, rangeEnd) - rangeStart,
    isClippedStart: start < rangeStart,
    isClippedEnd: end > rangeEnd,
  }
}

function compareClipped(first: ClippedItem, second: ClippedItem): number {
  return (
    first.startIndex - second.startIndex ||
    second.endIndex - first.endIndex ||
    first.item.id.localeCompare(second.item.id)
  )
}

/** Cada barra vai para a primeira faixa livre; barras que só se encostam (fim = início) dividem a faixa. */
export function assignLanes(clipped: readonly ClippedItem[]): { bars: PositionedBar[]; laneCount: number } {
  const laneEnds: number[] = []
  const bars = [...clipped].sort(compareClipped).map((entry) => {
    const freeLane = laneEnds.findIndex((laneEnd) => laneEnd <= entry.startIndex)
    const lane = freeLane === -1 ? laneEnds.length : freeLane
    laneEnds[lane] = entry.endIndex
    return { ...entry, lane }
  })
  return { bars, laneCount: Math.max(1, laneEnds.length) }
}

export function buildRows(
  resources: readonly TimelineResource[],
  items: readonly TimelineItem[],
  range: TimelineRange,
): TimelineRow[] {
  const clippedByResource = new Map<string, ClippedItem[]>()
  for (const item of items) {
    const clipped = clipItem(item, range)
    if (!clipped) continue
    const resourceClipped = clippedByResource.get(item.resourceId)
    if (resourceClipped) resourceClipped.push(clipped)
    else clippedByResource.set(item.resourceId, [clipped])
  }
  return resources.map((resource) => ({
    resource,
    ...assignLanes(clippedByResource.get(resource.id) ?? []),
  }))
}

/** Seções na ordem em que o grupo aparece; recurso sem grupo forma a seção sem título. */
export function groupRows(rows: readonly TimelineRow[]): ResourceSection[] {
  const sections = new Map<string | undefined, TimelineRow[]>()
  for (const row of rows) {
    const section = sections.get(row.resource.group)
    if (section) section.push(row)
    else sections.set(row.resource.group, [row])
  }
  return Array.from(sections, ([group, groupRowsList]) => ({ group, rows: groupRowsList }))
}

export function groupMarkersByDate(markers: readonly TimelineDayMarker[]): Map<string, TimelineDayMarker[]> {
  const byDate = new Map<string, TimelineDayMarker[]>()
  for (const marker of markers) {
    const sameDate = byDate.get(marker.date)
    if (sameDate) sameDate.push(marker)
    else byDate.set(marker.date, [marker])
  }
  return byDate
}

/** Lista por dia (celular): o item aparece em cada dia que cobre. */
export function buildDayList(params: {
  readonly days: readonly string[]
  readonly resources: readonly TimelineResource[]
  readonly items: readonly TimelineItem[]
  readonly markers: readonly TimelineDayMarker[]
}): DayListSection[] {
  const labelById = new Map(params.resources.map((resource) => [resource.id, resource.label]))
  const markersByDate = groupMarkersByDate(params.markers)
  const validItems = params.items.filter(hasValidDates)
  return params.days.map((date) => {
    const dayNumber = toDayNumber(date)
    const entries = validItems.flatMap((item): DayListEntry[] => {
      const start = toDayNumber(item.start)
      const end = Math.max(toDayNumber(item.end), start + 1)
      const resourceLabel = labelById.get(item.resourceId)
      if (resourceLabel === undefined || dayNumber < start || dayNumber >= end) return []
      return [{ item, resourceLabel, isStart: dayNumber === start }]
    })
    return { date, markers: markersByDate.get(date) ?? [], entries }
  })
}
