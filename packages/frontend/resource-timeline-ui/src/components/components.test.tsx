/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cliques, teclado e foco de verdade (happy-dom).
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { act } from 'react'

import { pressKey, setupDom, type DomHarness } from '../domHarness.test-helper'
import type { TimelineDayMarker, TimelineItem, TimelineResource, TimelineStatus } from '../types/timeline.types'
import { ResourceTimeline, type ResourceTimelineProps } from './ResourceTimeline'

let dom: DomHarness

let originalMatchMedia: typeof window.matchMedia

beforeAll(async () => {
  dom = await setupDom()
  originalMatchMedia = window.matchMedia
})
afterAll(() => dom.teardown())

afterEach(() => {
  window.matchMedia = originalMatchMedia
})

function useMobileViewport(): void {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia
}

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
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Dezembro de 2026')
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

  it('Home and End jump to the first and last day of the row', () => {
    const { container, unmount } = mountTimeline({ onCellClick: () => undefined })
    const cell = container.querySelector<HTMLElement>('[data-cell="1:5"]')!
    act(() => cell.focus())
    pressKey(cell, 'End')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1:30')
    pressKey(document.activeElement!, 'Home')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1:0')
    expect(container.querySelectorAll('button.rtl-cell[tabindex="0"]')).toHaveLength(1)
    unmount()
  })

  it('PageDown and PageUp change the period, report the range and keep focus on the same resource and day', () => {
    const ranges: string[] = []
    const { container, unmount } = mountTimeline({
      onCellClick: () => undefined,
      onRangeChange: (range) => ranges.push(range.start),
    })
    const cell = container.querySelector<HTMLElement>('[data-cell="1:30"]')!
    act(() => cell.focus())
    pressKey(cell, 'PageDown')
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Janeiro de 2027')
    expect(ranges.at(-1)).toBe('2027-01-01')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1:30')
    pressKey(document.activeElement!, 'PageUp')
    pressKey(document.activeElement!, 'PageUp')
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Novembro de 2026')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1:29')
    unmount()
  })

  it('PageDown from day 31 clamps focus to the last day of a 30-day month and of February', () => {
    const october = mountTimeline({ onCellClick: () => undefined, defaultAnchor: '2026-10-01' })
    const lastOctoberDay = october.container.querySelector<HTMLElement>('[data-cell="1:30"]')!
    act(() => lastOctoberDay.focus())
    pressKey(lastOctoberDay, 'PageDown')
    expect(october.container.querySelector('.rtl-title')?.textContent).toBe('Novembro de 2026')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1:29')
    october.unmount()

    const january = mountTimeline({ onCellClick: () => undefined, defaultAnchor: '2027-01-01' })
    const lastJanuaryDay = january.container.querySelector<HTMLElement>('[data-cell="1:30"]')!
    act(() => lastJanuaryDay.focus())
    pressKey(lastJanuaryDay, 'PageDown')
    expect(january.container.querySelector('.rtl-title')?.textContent).toBe('Fevereiro de 2027')
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1:27')
    january.unmount()
  })

  it('leaves keys with Ctrl, Meta or Alt to the browser (no navigation, no preventDefault)', () => {
    const { container, unmount } = mountTimeline({ onCellClick: () => undefined })
    const cell = container.querySelector<HTMLElement>('[data-cell="1:5"]')!
    act(() => cell.focus())
    for (const modifiers of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      for (const key of ['Home', 'End', 'PageUp', 'PageDown', 'ArrowRight', 'ArrowDown']) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers })
        act(() => {
          cell.dispatchEvent(event)
        })
        expect(event.defaultPrevented).toBe(false)
      }
    }
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1:5')
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Dezembro de 2026')
    unmount()
  })

  it('ignores Home, End and PageDown outside the creation cells', () => {
    const { container, unmount } = mountTimeline()
    pressKey(container.querySelector('.rtl-scroll')!, 'PageDown')
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Dezembro de 2026')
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
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Janeiro de 2027')
    expect(container.querySelectorAll('.rtl-desktop .rtl-day-head')).toHaveLength(31)
    click(container.querySelector('[aria-label="Período anterior"]')!)
    click(container.querySelector('[aria-label="Período anterior"]')!)
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Novembro de 2026')
    expect(container.querySelectorAll('.rtl-desktop .rtl-day-head')).toHaveLength(30)
    click(byText(container, 'Hoje'))
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Dezembro de 2026')
    expect(ranges).toEqual([
      'month:2026-12-01:2027-01-01',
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
    useMobileViewport()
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
    useMobileViewport()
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
    mountTimeline({ resources, items }).unmount()
    const originalFormat = Intl.DateTimeFormat
    let constructions = 0
    Intl.DateTimeFormat = new Proxy(originalFormat, {
      construct(target, args, newTarget) {
        constructions += 1
        return Reflect.construct(target, args, newTarget)
      },
    })
    const startedAt = performance.now()
    let mounted: ReturnType<typeof mountTimeline>
    try {
      mounted = mountTimeline({ resources, items })
    } finally {
      Intl.DateTimeFormat = originalFormat
    }
    const elapsed = performance.now() - startedAt
    const { container, unmount } = mounted
    expect(container.querySelectorAll('.rtl-desktop .rtl-bar')).toHaveLength(150)
    expect(constructions).toBe(0)
    expect(elapsed).toBeLessThan(1500)
    unmount()
  })
})

describe('review fixes', () => {
  it('keeps exactly one tab stop after the grid shrinks from month to week', () => {
    const { container, unmount } = mountTimeline({ onCellClick: () => undefined })
    const far = container.querySelector<HTMLElement>('[data-cell="1:20"]')!
    act(() => far.focus())
    expect(container.querySelectorAll('button.rtl-cell[tabindex="0"]')).toHaveLength(1)
    click(byText(container, 'Semana'))
    const stops = container.querySelectorAll<HTMLElement>('button.rtl-cell[tabindex="0"]')
    expect(stops).toHaveLength(1)
    expect(stops[0]?.dataset['cell']).toBe('0:0')
    unmount()
  })

  it('mounts only the grid on desktop and only the day list on mobile', () => {
    const desktop = mountTimeline()
    expect(desktop.container.querySelector('.rtl-mobile')).toBeNull()
    expect(desktop.container.querySelector('.rtl-desktop .rtl-grid')).not.toBeNull()
    desktop.unmount()
    useMobileViewport()
    const mobile = mountTimeline()
    expect(mobile.container.querySelector('.rtl-desktop')).toBeNull()
    expect(mobile.container.querySelector('.rtl-grid')).toBeNull()
    mobile.unmount()
  })

  it('does not point aria-describedby at a tooltip that repeats the accessible name', () => {
    const { container, unmount } = mountTimeline()
    const bars = container.querySelectorAll<HTMLButtonElement>('.rtl-desktop .rtl-bar')
    expect(bars[0]?.hasAttribute('aria-describedby')).toBe(false)
    expect(bars[2]?.hasAttribute('aria-describedby')).toBe(true)
    unmount()
  })

  it('keeps the tooltip through the focus scroll, then closes it when the grid scrolls', () => {
    const realNow = Date.now
    let fakeNow = 1_000_000
    Date.now = () => fakeNow
    try {
      const { container, unmount } = mountTimeline()
      const bar = container.querySelectorAll<HTMLButtonElement>('.rtl-desktop .rtl-bar')[2]!
      const bubble = bar.parentElement!.querySelector<HTMLElement>('[role="tooltip"]')!
      const scroller = container.querySelector('.rtl-scroll')!
      act(() => bar.focus())
      expect(bubble.hidden).toBe(false)
      act(() => {
        scroller.dispatchEvent(new Event('scroll'))
      })
      expect(bubble.hidden).toBe(false)
      fakeNow += 500
      act(() => {
        scroller.dispatchEvent(new Event('scroll'))
      })
      expect(bubble.hidden).toBe(true)
      unmount()
    } finally {
      Date.now = realNow
    }
  })

  it('shows a tooltip for a truncated resource label only', () => {
    const { container, unmount } = mountTimeline()
    const label = container.querySelector<HTMLElement>('.rtl-resource-label > span')!
    const bubble = label.parentElement!.querySelector<HTMLElement>('[role="tooltip"]')!
    const hover = (): void => {
      act(() => {
        label.parentElement!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
      })
    }
    hover()
    expect(bubble.hidden).toBe(true)
    Object.defineProperty(label, 'scrollWidth', { value: 300, configurable: true })
    Object.defineProperty(label, 'clientWidth', { value: 100, configurable: true })
    hover()
    expect(bubble.hidden).toBe(false)
    expect(bubble.textContent).toBe('Unidade A')
    unmount()
  })

  it('reports the initial range once on mount', () => {
    const ranges: string[] = []
    const { unmount } = mountTimeline({
      defaultView: 'week',
      onRangeChange: (range, view) => ranges.push(`${view}:${range.start}`),
    })
    expect(ranges).toEqual(['week:2026-11-30'])
    unmount()
  })

  it('falls back to today when defaultAnchor is invalid', () => {
    const { container, unmount } = mountTimeline({ defaultAnchor: '2026-99-99' })
    expect(container.querySelector('.rtl-title')?.textContent).toBe('Dezembro de 2026')
    unmount()
  })

  it('does not crash on an item with an invalid date', () => {
    const broken: TimelineItem = { ...ITEMS[0]!, id: 'bad', start: 'nope' }
    const { container, unmount } = mountTimeline({ items: [broken, ...ITEMS] })
    expect(container.querySelectorAll('.rtl-desktop .rtl-bar')).toHaveLength(3)
    unmount()
  })

  it('shares one interval across countdowns and stops it when none is mounted', () => {
    const originalSet = globalThis.setInterval
    const originalClear = globalThis.clearInterval
    let created = 0
    let cleared = 0
    globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => {
      created += 1
      return originalSet(...args)
    }) as typeof setInterval
    globalThis.clearInterval = ((...args: Parameters<typeof clearInterval>) => {
      cleared += 1
      return originalClear(...args)
    }) as typeof clearInterval
    try {
      const withCountdowns = ITEMS.map((item) => ({ ...item, countdownUntil: '2026-12-02T12:30:05Z' }))
      const { unmount } = mountTimeline({ items: withCountdowns })
      expect(created).toBe(1)
      unmount()
      expect(cleared).toBe(1)
    } finally {
      globalThis.setInterval = originalSet
      globalThis.clearInterval = originalClear
    }
  })
})

describe('stylesheet contract', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')

  it('defaults status and marker colors to the muted color so unknown statuses stay visible', () => {
    expect(css).toMatch(/\.rtl-root \{[^}]*--rtl-status-color: var\(--rtl-color-muted\)/)
    expect(css).toMatch(/\.rtl-root \{[^}]*--rtl-marker-color: var\(--rtl-color-muted\)/)
    const { container, unmount } = mountTimeline()
    const unknown = container.querySelectorAll<HTMLElement>('.rtl-desktop .rtl-bar')[2]!
    expect(unknown.className).toContain('rtl-status--mystery')
    unmount()
  })

  it('raises the hovered or focused bar slot above the sticky header and resource column', () => {
    expect(css).toMatch(/\.rtl-bar-slot:hover,\s*\.rtl-bar-slot:focus-within \{\s*z-index: 6;/)
  })

  it('does not title-case text in CSS: capitalization happens in the formatter', () => {
    expect(css).not.toMatch(/text-transform:\s*capitalize/)
  })

  it('keeps the Month/Week segments apart and toolbar targets at 44px on touch and small screens', () => {
    expect(css).toMatch(/\.rtl-segmented \{[^}]*gap: 0\.25rem/)
    expect(css).not.toMatch(/margin-left: -1px/)
    expect(css).toMatch(
      /@media \(pointer: coarse\), \(max-width: 639px\) \{\s*\.rtl-button,\s*\.rtl-segment \{\s*min-height: 2\.75rem;[\s\S]*?\.rtl-button--icon \{\s*width: 2\.75rem;/,
    )
  })

  it('gives day markers a focus and hit area of 24px (44px on touch) without resizing the dot', () => {
    expect(css).toMatch(/\.rtl-tooltip\.rtl-marker-target \{[^}]*min-width: 1\.5rem;[^}]*min-height: 1\.5rem;/)
    expect(css).toMatch(/@media \(pointer: coarse\) \{[\s\S]*?\.rtl-marker-target \{[^}]*min-height: 2\.75rem;/)
    expect(css).toMatch(/\.rtl-marker-dot \{\s*display: block;\s*width: 0\.5rem;\s*height: 0\.5rem;/)
    const { container, unmount } = mountTimeline()
    expect(container.querySelector('.rtl-day-head .rtl-tooltip')?.className).toContain('rtl-marker-target')
    unmount()
  })
})
