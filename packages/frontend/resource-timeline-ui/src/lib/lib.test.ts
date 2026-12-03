/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import type { TimelineItem } from '../types/timeline.types'
import { formatRemaining, remainingUntil } from './countdown'
import {
  addDays,
  addMonths,
  diffDays,
  getVisibleRange,
  listDays,
  shiftAnchor,
  startOfWeek,
  isValidIsoDate,
  todayIsoDate,
  toDayNumber,
  weekdayOf,
} from './dates'
import { capitalizeFirst, formatListDayTitle, formatPeriodTitle, formatWeekday } from './format'
import { assignLanes, buildDayList, buildRows, clipItem, groupRows } from './layout'

function item(id: string, start: string, end: string, resourceId = 'r1'): TimelineItem {
  return { id, resourceId, start, end, status: 'confirmed', label: id }
}

const DECEMBER = { start: '2026-12-01', end: '2027-01-01' }

describe('dates', () => {
  it('adds days across month, year and leap boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('is not affected by DST transitions (23h and 25h days)', () => {
    expect(diffDays('2026-03-08', '2026-03-09')).toBe(1)
    expect(diffDays('2026-11-01', '2026-11-02')).toBe(1)
    expect(diffDays('2026-01-01', '2027-01-01')).toBe(365)
    expect(listDays({ start: '2026-10-31', end: '2026-11-03' })).toEqual(['2026-10-31', '2026-11-01', '2026-11-02'])
  })

  it('rejects malformed and non-existent dates', () => {
    expect(() => toDayNumber('2026-02-30')).toThrow(RangeError)
    expect(() => toDayNumber('2026-1-1')).toThrow(RangeError)
    expect(() => toDayNumber('2026-12-01T00:00:00Z')).toThrow(RangeError)
  })

  it('computes the weekday and the week start', () => {
    expect(weekdayOf('1970-01-01')).toBe(4)
    expect(weekdayOf('2026-12-02')).toBe(3)
    expect(startOfWeek('2026-12-02', 1)).toBe('2026-11-30')
    expect(startOfWeek('2026-12-02', 0)).toBe('2026-11-29')
    expect(startOfWeek('2026-11-30', 1)).toBe('2026-11-30')
    expect(startOfWeek('2026-12-06', 1)).toBe('2026-11-30')
  })

  it('computes visible ranges for month and week', () => {
    expect(getVisibleRange('month', '2026-12-17', 1)).toEqual({ start: '2026-12-01', end: '2027-01-01' })
    expect(getVisibleRange('month', '2028-02-10', 1)).toEqual({ start: '2028-02-01', end: '2028-03-01' })
    expect(getVisibleRange('week', '2026-12-02', 1)).toEqual({ start: '2026-11-30', end: '2026-12-07' })
    expect(listDays(getVisibleRange('month', '2026-12-17', 1))).toHaveLength(31)
    expect(listDays(getVisibleRange('month', '2027-02-01', 1))).toHaveLength(28)
  })

  it('shifts the anchor by month or week, wrapping the year', () => {
    expect(shiftAnchor('month', '2026-12-17', 1)).toBe('2027-01-01')
    expect(shiftAnchor('month', '2026-01-17', -1)).toBe('2025-12-01')
    expect(shiftAnchor('week', '2026-12-30', 1)).toBe('2027-01-06')
    expect(addMonths('2026-12-31', 0)).toBe('2026-12-01')
  })

  it('resolves today in the given IANA time zone', () => {
    const instant = new Date('2026-12-02T01:30:00Z')
    expect(todayIsoDate(instant, 'UTC')).toBe('2026-12-02')
    expect(todayIsoDate(instant, 'America/Sao_Paulo')).toBe('2026-12-01')
  })

  it('validates date-only strings', () => {
    expect(isValidIsoDate('2026-12-02')).toBe(true)
    expect(isValidIsoDate('2026-02-30')).toBe(false)
    expect(isValidIsoDate('garbage')).toBe(false)
  })
})

describe('clipItem', () => {
  it('maps an inside item to column indexes with an exclusive end', () => {
    expect(clipItem(item('a', '2026-12-05', '2026-12-08'), DECEMBER)).toMatchObject({
      startIndex: 4,
      endIndex: 7,
      isClippedStart: false,
      isClippedEnd: false,
    })
  })

  it('clips items that cross either edge', () => {
    expect(clipItem(item('a', '2026-11-28', '2026-12-03'), DECEMBER)).toMatchObject({
      startIndex: 0,
      endIndex: 2,
      isClippedStart: true,
      isClippedEnd: false,
    })
    expect(clipItem(item('a', '2026-12-30', '2027-01-04'), DECEMBER)).toMatchObject({
      startIndex: 29,
      endIndex: 31,
      isClippedStart: false,
      isClippedEnd: true,
    })
    expect(clipItem(item('a', '2026-11-01', '2027-02-01'), DECEMBER)).toMatchObject({ startIndex: 0, endIndex: 31 })
  })

  it('drops items fully outside; an item ending on the first day is outside (end exclusive)', () => {
    expect(clipItem(item('a', '2026-11-20', '2026-12-01'), DECEMBER)).toBeUndefined()
    expect(clipItem(item('a', '2027-01-01', '2027-01-03'), DECEMBER)).toBeUndefined()
  })

  it('gives a zero-length or inverted item one day', () => {
    expect(clipItem(item('a', '2026-12-05', '2026-12-05'), DECEMBER)).toMatchObject({ startIndex: 4, endIndex: 5 })
    expect(clipItem(item('a', '2026-12-05', '2026-12-01'), DECEMBER)).toMatchObject({ startIndex: 4, endIndex: 5 })
  })
})

describe('assignLanes', () => {
  function lanesOf(items: TimelineItem[]): Record<string, number> {
    const clipped = items.flatMap((entry) => clipItem(entry, DECEMBER) ?? [])
    return Object.fromEntries(assignLanes(clipped).bars.map((bar) => [bar.item.id, bar.lane]))
  }

  it('uses one lane when nothing overlaps', () => {
    const { laneCount } = assignLanes([])
    expect(laneCount).toBe(1)
    expect(lanesOf([item('a', '2026-12-01', '2026-12-03'), item('b', '2026-12-05', '2026-12-07')])).toEqual({
      a: 0,
      b: 0,
    })
  })

  it('lets back-to-back items (checkout day = check-in day) share a lane', () => {
    expect(lanesOf([item('a', '2026-12-01', '2026-12-03'), item('b', '2026-12-03', '2026-12-05')])).toEqual({
      a: 0,
      b: 0,
    })
  })

  it('stacks overlapping items in separate lanes and reuses freed lanes', () => {
    const lanes = lanesOf([
      item('a', '2026-12-01', '2026-12-10'),
      item('b', '2026-12-02', '2026-12-04'),
      item('c', '2026-12-03', '2026-12-06'),
      item('d', '2026-12-04', '2026-12-08'),
    ])
    expect(lanes).toEqual({ a: 0, b: 1, c: 2, d: 1 })
  })

  it('never overlaps two bars on the same lane (property over a dense set)', () => {
    const items = Array.from({ length: 40 }, (_, index) =>
      item(
        `i${String(index).padStart(2, '0')}`,
        `2026-12-${String(1 + (index % 20)).padStart(2, '0')}`,
        `2026-12-${String(3 + (index % 25)).padStart(2, '0')}`,
      ),
    )
    const clipped = items.flatMap((entry) => clipItem(entry, DECEMBER) ?? [])
    const { bars, laneCount } = assignLanes(clipped)
    for (let lane = 0; lane < laneCount; lane += 1) {
      const sameLane = bars.filter((bar) => bar.lane === lane).sort((x, y) => x.startIndex - y.startIndex)
      sameLane
        .slice(1)
        .forEach((bar, index) => expect(bar.startIndex).toBeGreaterThanOrEqual(sameLane[index]!.endIndex))
    }
  })

  it('is deterministic regardless of input order', () => {
    const items = [
      item('a', '2026-12-01', '2026-12-05'),
      item('b', '2026-12-01', '2026-12-05'),
      item('c', '2026-12-02', '2026-12-03'),
    ]
    expect(lanesOf(items)).toEqual(lanesOf([...items].reverse()))
  })
})

describe('buildRows and groupRows', () => {
  const resources = [
    { id: 'r1', label: 'Unidade A', group: 'Bloco 1' },
    { id: 'r2', label: 'Unidade B', group: 'Bloco 2' },
    { id: 'r3', label: 'Unidade C', group: 'Bloco 1' },
  ]

  it('keeps resource order, ignores unknown resources and out-of-range items', () => {
    const rows = buildRows(
      resources,
      [
        item('a', '2026-12-01', '2026-12-03', 'r2'),
        item('x', '2026-12-01', '2026-12-03', 'ghost'),
        item('old', '2026-01-01', '2026-01-03', 'r1'),
      ],
      DECEMBER,
    )
    expect(rows.map((row) => row.resource.id)).toEqual(['r1', 'r2', 'r3'])
    expect(rows.map((row) => row.bars.length)).toEqual([0, 1, 0])
    expect(rows.every((row) => row.laneCount >= 1)).toBe(true)
  })

  it('groups by first appearance, merging non-contiguous resources', () => {
    const sections = groupRows(buildRows(resources, [], DECEMBER))
    expect(sections.map((section) => section.group)).toEqual(['Bloco 1', 'Bloco 2'])
    expect(sections[0]?.rows.map((row) => row.resource.id)).toEqual(['r1', 'r3'])
  })

  it('handles 50 resources x 31 days with many items quickly', () => {
    const many = Array.from({ length: 50 }, (_, index) => ({ id: `r${index}`, label: `U${index}` }))
    const items = many.flatMap((resource) =>
      Array.from({ length: 8 }, (_, slot) =>
        item(
          `${resource.id}-${slot}`,
          `2026-12-${String(1 + slot * 3).padStart(2, '0')}`,
          `2026-12-${String(5 + slot * 3).padStart(2, '0')}`,
          resource.id,
        ),
      ),
    )
    const startedAt = performance.now()
    const rows = buildRows(many, items, DECEMBER)
    expect(rows).toHaveLength(50)
    expect(performance.now() - startedAt).toBeLessThan(200)
  })
})

describe('buildDayList', () => {
  it('lists an item on every day it covers, with markers, and flags the first day', () => {
    const days = listDays({ start: '2026-12-01', end: '2026-12-05' })
    const sections = buildDayList({
      days,
      resources: [{ id: 'r1', label: 'Unidade A' }],
      items: [item('a', '2026-11-30', '2026-12-03'), item('orphan', '2026-12-01', '2026-12-02', 'ghost')],
      markers: [{ date: '2026-12-02', kind: 'holiday', label: 'Feriado' }],
    })
    expect(sections.map((section) => section.entries.length)).toEqual([1, 1, 0, 0])
    expect(sections[0]?.entries[0]).toMatchObject({ resourceLabel: 'Unidade A', isStart: false })
    expect(sections[1]?.markers).toEqual([{ date: '2026-12-02', kind: 'holiday', label: 'Feriado' }])
  })
})

describe('countdown and titles', () => {
  it('formats the remaining time and clamps at zero', () => {
    const now = new Date('2026-12-02T10:00:00Z')
    expect(formatRemaining(remainingUntil('2026-12-02T12:30:05Z', now), 'd')).toBe('02:30:05')
    expect(formatRemaining(remainingUntil('2026-12-04T10:00:00Z', now), 'd')).toBe('2 d 00:00:00')
    expect(remainingUntil('2026-12-01T10:00:00Z', now).isExpired).toBe(true)
  })

  it('treats an unparseable expiry as expired instead of producing NaN', () => {
    const remaining = remainingUntil('not-a-date', new Date('2026-12-02T10:00:00Z'))
    expect(remaining).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true })
  })

  it('titles the period in the locale', () => {
    expect(formatPeriodTitle('month', '2026-12-01', '2027-01-01', 'en')).toBe('December 2026')
    expect(formatPeriodTitle('week', '2026-11-30', '2026-12-07', 'en')).toContain('Dec 6, 2026')
  })

  it('capitalizes only the first letter in pt-BR, keeping prepositions lowercase', () => {
    expect(formatPeriodTitle('month', '2026-12-01', '2027-01-01', 'pt-BR')).toBe('Dezembro de 2026')
    expect(formatPeriodTitle('week', '2026-11-30', '2026-12-07', 'pt-BR')).toBe('30 de nov. – 6 de dez. de 2026')
    expect(formatListDayTitle('2026-12-01', 'pt-BR')).toBe('Terça-feira, 1 de dezembro')
    expect(formatWeekday('2026-12-01', 'pt-BR')).toBe('Ter.')
  })
})

describe('invalid item dates', () => {
  const range = { start: '2026-12-01', end: '2027-01-01' }
  const broken: TimelineItem = {
    id: 'bad',
    resourceId: 'a',
    start: '2026-13-40',
    end: '2026-12-05',
    status: 'confirmed',
    label: 'Quebrado',
  }
  const good: TimelineItem = { ...broken, id: 'good', start: '2026-12-02', label: 'Bom' }

  it('skips items with invalid dates in the grid and in the day list instead of throwing', () => {
    expect(clipItem(broken, range)).toBeUndefined()
    const rows = buildRows([{ id: 'a', label: 'A' }], [broken, good], range)
    expect(rows[0]?.bars.map((bar) => bar.item.id)).toEqual(['good'])
    const list = buildDayList({
      days: ['2026-12-02'],
      resources: [{ id: 'a', label: 'A' }],
      items: [broken, good],
      markers: [],
    })
    expect(list[0]?.entries.map((entry) => entry.item.id)).toEqual(['good'])
  })
})

describe('capitalizeFirst', () => {
  it('uses the locale casing rules: Turkish dotted İ, unchanged for scripts without case', () => {
    expect(capitalizeFirst('izmir', 'tr')).toBe('İzmir')
    expect(capitalizeFirst('ılık', 'tr')).toBe('Ilık')
    expect(capitalizeFirst('izmir', 'en')).toBe('Izmir')
    expect(capitalizeFirst('十二月 2026', 'zh-CN')).toBe('十二月 2026')
    expect(capitalizeFirst('', 'zh-CN')).toBe('')
  })
})
