/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cliques, teclado e foco de verdade (happy-dom).
 */

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { act } from 'react'

import { pressKey, setupDom, type DomHarness } from '../domHarness.test-helper'
import type { TimelineDayMarker, TimelineItem, TimelineResource, TimelineStatus } from '../types/timeline.types'
import { ResourceTimeline, type ResourceTimelineProps } from './ResourceTimeline'

let dom: DomHarness

beforeAll(async () => {
  dom = await setupDom()
})
afterAll(() => dom.teardown())

const NOW = new Date('2026-12-02T10:00:00Z')
const RESOURCES: TimelineResource[] = [
  { id: 'a', label: 'Unidade A', group: 'Bloco 1' },
  { id: 'b', label: 'Unidade B', group: 'Bloco 2' },
]
const STATUSES: TimelineStatus[] = [
  { key: 'confirmed', label: 'Confirmada' },
  { key: 'pending', label: 'Pré-reserva', className: 'host-pending' },
]
const ITEMS: TimelineItem[] = [
  { id: '1', resourceId: 'a', start: '2026-12-02', end: '2026-12-05', status: 'confirmed', label: 'Reserva 1' },
  {
    id: '2',
    resourceId: 'a',
    start: '2026-12-03',
    end: '2026-12-06',
    status: 'pending',
    label: 'Reserva 2',
    isTentative: true,
    countdownUntil: '2026-12-02T12:30:05Z',
  },
  {
    id: '3',
    resourceId: 'b',
    start: '2026-12-10',
    end: '2026-12-12',
    status: 'mystery',
    label: 'Reserva 3',
    tooltip: 'Dica própria',
  },
]
const MARKERS: TimelineDayMarker[] = [{ date: '2026-12-08', kind: 'holiday', label: 'Feriado local' }]

function mountTimeline(overrides: Partial<ResourceTimelineProps> = {}) {
  return dom.mount(
    <ResourceTimeline
      resources={RESOURCES}
      items={ITEMS}
      statuses={STATUSES}
      dayMarkers={MARKERS}
      defaultAnchor="2026-12-01"
      now={() => NOW}
      timeZone="UTC"
      {...overrides}
    />,
  )
}

function click(element: Element): void {
  act(() => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  })
}

function byText(container: ParentNode, text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find((button) => button.textContent?.trim() === text)
  if (!found) throw new Error(`botão "${text}" não encontrado`)
  return found
}

describe('grid', () => {
  it('renders the month with groups, resource rows, day headers and bars as named buttons', () => {
    const { container, unmount } = mountTimeline()
    expect(container.querySelector('.rtl-title')?.textContent).toBe('dezembro de 2026')
    expect(container.querySelectorAll('.rtl-desktop .rtl-day-head')).toHaveLength(31)
    expect(Array.from(container.querySelectorAll('.rtl-group-title')).map((node) => node.textContent)).toEqual([
      'Bloco 1',
      'Bloco 2',
    ])
    const bar = container.querySelector<HTMLButtonElement>('.rtl-desktop .rtl-bar')!
    expect(bar.getAttribute('aria-label')).toBe(
      'Reserva 1, de 2 de dezembro de 2026 até 5 de dezembro de 2026, Confirmada',
    )
    expect(container.querySelectorAll('.rtl-desktop .rtl-bar')).toHaveLength(3)
    unmount()
  })

  it('stacks overlapping items of one resource in different lanes and places them by column', () => {
    const { container, unmount } = mountTimeline()
    const slots = Array.from(container.querySelectorAll<HTMLElement>('.rtl-desktop .rtl-bar-slot'))
    expect(slots[0]?.style.gridRow).toBe('1')
    expect(slots[1]?.style.gridRow).toBe('2')
    expect(slots[0]?.style.gridColumn).toBe('3 / 6')
    unmount()
  })

  it('uses the host class per status, a tentative marker and a fallback label for unknown statuses', () => {
    const { container, unmount } = mountTimeline()
    const bars = Array.from(container.querySelectorAll<HTMLElement>('.rtl-desktop .rtl-bar'))
    expect(bars[1]?.className).toContain('host-pending')
    expect(bars[1]?.className).toContain('rtl-bar--tentative')
    expect(bars[2]?.className).toContain('rtl-status--mystery')
    expect(bars[2]?.getAttribute('aria-label')).toContain('mystery')
    unmount()
  })

  it('shows the countdown and the legend pills with the status text', () => {
    const { container, unmount } = mountTimeline()
    expect(container.querySelector('.rtl-desktop .rtl-countdown')?.textContent).toBe('expira em 02:30:05')
    expect(Array.from(container.querySelectorAll('.rtl-legend .rtl-pill')).map((pill) => pill.textContent)).toEqual([
      'Confirmada',
      'Pré-reserva',
    ])
    unmount()
  })

  it('marks the marker day in header and cells, and the today header', () => {
    const { container, unmount } = mountTimeline()
    const heads = container.querySelectorAll('.rtl-desktop .rtl-day-head')
    expect(heads[7]?.className).toContain('rtl-marker--holiday')
    expect(heads[1]?.hasAttribute('data-today')).toBe(true)
    expect(container.querySelector('.rtl-marker-dot')?.getAttribute('aria-label')).toBe('Feriado local')
    unmount()
  })

  it('renders no cell buttons without onCellClick and no resources message when empty', () => {
    const { container, unmount } = mountTimeline()
    expect(container.querySelectorAll('button.rtl-cell')).toHaveLength(0)
    unmount()
    const empty = mountTimeline({ resources: [], items: [] })
    expect(empty.container.querySelector('.rtl-empty')?.textContent).toBe('Nenhum recurso para mostrar.')
    empty.unmount()
  })
})

describe('interaction', () => {
  it('calls onItemClick and onCellClick(resourceId, date)', () => {
    const clicked: string[] = []
    const { container, unmount } = mountTimeline({
      onItemClick: (item) => clicked.push(`item:${item.id}`),
      onCellClick: (resourceId, date) => clicked.push(`cell:${resourceId}:${date}`),
    })
    click(container.querySelector('.rtl-desktop .rtl-bar')!)
    click(container.querySelector('[data-cell="1:4"]')!)
    expect(clicked).toEqual(['item:1', 'cell:b:2026-12-05'])
    expect(container.querySelector('[data-cell="1:4"]')?.getAttribute('aria-label')).toBe(
      'Criar em Unidade B no dia 5 de dezembro de 2026',
    )
    unmount()
  })

  it('moves focus between cells with the arrow keys and keeps a single tab stop', () => {
    const { container, unmount } = mountTimeline({ onCellClick: () => undefined })
    const first = container.querySelector<HTMLElement>('[data-cell="0:0"]')!
    act(() => first.focus())
    pressKey(first, 'ArrowRight')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('0:1')
    pressKey(document.activeElement!, 'ArrowDown')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1:1')
    pressKey(document.activeElement!, 'ArrowUp')
    pressKey(document.activeElement!, 'ArrowUp')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('0:1')
    expect(container.querySelectorAll('button.rtl-cell[tabindex="0"]')).toHaveLength(1)
    unmount()
  })

  it('opens the tooltip on focus, closes on blur and Escape, and prefers the custom tooltip text', () => {
    const { container, unmount } = mountTimeline()
    const bars = container.querySelectorAll<HTMLButtonElement>('.rtl-desktop .rtl-bar')
    const customBar = bars[2]!
    const bubble = customBar.parentElement!.querySelector<HTMLElement>('[role="tooltip"]')!
    expect(bubble.hidden).toBe(true)
    act(() => customBar.focus())
    expect(bubble.hidden).toBe(false)
    expect(bubble.textContent).toBe('Dica própria')
    expect(customBar.getAttribute('aria-describedby')).toBe(bubble.id)
    pressKey(document.body, 'Escape')
    expect(bubble.hidden).toBe(true)
    act(() => customBar.focus())
    act(() => customBar.blur())
    expect(bubble.hidden).toBe(true)
    unmount()
  })
})

describe('navigation', () => {
  it('goes to next/previous month, to today, and reports each range', () => {
    const ranges: string[] = []
    const { container, unmount } = mountTimeline({
      onRangeChange: (range, view) => ranges.push(`${view}:${range.start}:${range.end}`),
    })
    click(container.querySelector('[aria-label="Próximo período"]')!)
    expect(container.querySelector('.rtl-title')?.textContent).toBe('janeiro de 2027')
    expect(container.querySelectorAll('.rtl-desktop .rtl-day-head')).toHaveLength(31)
    click(container.querySelector('[aria-label="Período anterior"]')!)
    click(container.querySelector('[aria-label="Período anterior"]')!)
    expect(container.querySelector('.rtl-title')?.textContent).toBe('novembro de 2026')
    expect(container.querySelectorAll('.rtl-desktop .rtl-day-head')).toHaveLength(30)
    click(byText(container, 'Hoje'))
    expect(container.querySelector('.rtl-title')?.textContent).toBe('dezembro de 2026')
    expect(ranges).toEqual([
      'month:2027-01-01:2027-02-01',
      'month:2026-12-01:2027-01-01',
      'month:2026-11-01:2026-12-01',
      'month:2026-12-01:2027-01-01',
    ])
    unmount()
  })

  it('switches between month and week with a pressed state, keeping the anchored day', () => {
    const { container, unmount } = mountTimeline({ defaultAnchor: '2026-12-17' })
    expect(byText(container, 'Mês').getAttribute('aria-pressed')).toBe('true')
    click(byText(container, 'Semana'))
    expect(byText(container, 'Semana').getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelectorAll('.rtl-desktop .rtl-day-head')).toHaveLength(7)
    expect(container.querySelector('.rtl-grid--week')).not.toBeNull()
    click(container.querySelector('[aria-label="Próximo período"]')!)
    expect(container.querySelector('.rtl-desktop .rtl-day-number')?.textContent).toBe('21')
    expect(container.querySelector('select')).toBeNull()
    unmount()
  })
})

describe('locale and mobile list', () => {
  it('renders in English and lets the host override single messages', () => {
    const { container, unmount } = mountTimeline({ locale: 'en', messages: { today: 'Go to today' } })
    expect(container.querySelector('.rtl-title')?.textContent).toBe('December 2026')
    expect(byText(container, 'Go to today')).toBeDefined()
    expect(container.querySelector('.rtl-desktop .rtl-bar')?.getAttribute('aria-label')).toBe(
      'Reserva 1, from December 2, 2026 to December 5, 2026, Confirmada',
    )
    unmount()
  })

  it('renders one section per day with one card per item, pills, markers and an empty note', () => {
    const { container, unmount } = mountTimeline()
    const sections = container.querySelectorAll('.rtl-mobile .rtl-day')
    expect(sections).toHaveLength(31)
    const thirdDay = sections[1]!
    expect(thirdDay.querySelectorAll('.rtl-card')).toHaveLength(1)
    expect(sections[3]!.querySelectorAll('.rtl-card')).toHaveLength(2)
    expect(sections[0]!.querySelector('.rtl-day-empty')?.textContent).toBe('Sem itens neste dia')
    expect(sections[7]!.querySelector('.rtl-day-marker')?.textContent).toBe('Feriado local')
    expect(sections[3]!.querySelectorAll('.rtl-card .rtl-pill')).toHaveLength(3)
    expect(thirdDay.querySelector('.rtl-card-meta')?.textContent).toBe('Unidade A')
    expect(sections[3]!.querySelector('.rtl-card-meta')?.textContent).toContain('continua')
    unmount()
  })

  it('calls onItemClick from a mobile card', () => {
    const clicked: string[] = []
    const { container, unmount } = mountTimeline({ onItemClick: (item) => clicked.push(item.id) })
    click(container.querySelector('.rtl-mobile .rtl-card')!)
    expect(clicked).toEqual(['1'])
    unmount()
  })
})

describe('performance', () => {
  it('renders 50 resources x 31 days within a reasonable time', () => {
    const resources = Array.from({ length: 50 }, (_, index) => ({ id: `r${index}`, label: `Unidade ${index}` }))
    const items = resources.flatMap((resource) =>
      [0, 1, 2].map((slot): TimelineItem => ({
        id: `${resource.id}-${slot}`,
        resourceId: resource.id,
        start: `2026-12-${String(2 + slot * 9).padStart(2, '0')}`,
        end: `2026-12-${String(6 + slot * 9).padStart(2, '0')}`,
        status: 'confirmed',
        label: `R ${slot}`,
      })),
    )
    const startedAt = performance.now()
    const { container, unmount } = mountTimeline({ resources, items })
    const elapsed = performance.now() - startedAt
    expect(container.querySelectorAll('.rtl-desktop .rtl-bar')).toHaveLength(150)
    expect(elapsed).toBeLessThan(3000)
    unmount()
  })
})
