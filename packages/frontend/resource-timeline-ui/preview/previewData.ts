import type { TimelineDayMarker, TimelineItem, TimelineResource, TimelineStatus } from '../src'

export const PREVIEW_NOW = new Date('2026-12-02T15:00:00Z')

export const PREVIEW_STATUSES: readonly TimelineStatus[] = [
  { key: 'confirmed', label: 'Confirmada' },
  { key: 'pending', label: 'Pré-reserva' },
  { key: 'blocked', label: 'Bloqueio' },
  { key: 'maintenance', label: 'Manutenção' },
]

export const PREVIEW_RESOURCES: readonly TimelineResource[] = [
  { id: 'a', label: 'Unidade A', group: 'Bloco 1' },
  { id: 'b', label: 'Unidade B', group: 'Bloco 1' },
  { id: 'c', label: 'Unidade C', group: 'Bloco 2' },
  { id: 'd', label: 'Unidade D com um nome bem comprido', group: 'Bloco 2' },
]

export const PREVIEW_ITEMS: readonly TimelineItem[] = [
  { id: '1', resourceId: 'a', start: '2026-11-28', end: '2026-12-04', status: 'confirmed', label: 'Reserva 1001' },
  {
    id: '2',
    resourceId: 'a',
    start: '2026-12-03',
    end: '2026-12-06',
    status: 'pending',
    label: 'Reserva 1002',
    isTentative: true,
    countdownUntil: '2026-12-02T18:30:00Z',
  },
  {
    id: '3',
    resourceId: 'a',
    start: '2026-12-10',
    end: '2026-12-13',
    status: 'confirmed',
    label: 'Reserva 1003',
    tooltip: 'Reserva 1003 — 3 diárias',
  },
  {
    id: '4',
    resourceId: 'b',
    start: '2026-12-05',
    end: '2026-12-09',
    status: 'blocked',
    label: 'Bloqueio do proprietário',
  },
  { id: '5', resourceId: 'b', start: '2026-12-09', end: '2026-12-12', status: 'confirmed', label: 'Reserva 1004' },
  { id: '6', resourceId: 'c', start: '2026-12-14', end: '2026-12-31', status: 'maintenance', label: 'Reforma' },
  { id: '7', resourceId: 'd', start: '2026-12-01', end: '2026-12-03', status: 'confirmed', label: 'Reserva 1005' },
  {
    id: '8',
    resourceId: 'd',
    start: '2026-12-02',
    end: '2026-12-05',
    status: 'pending',
    label: 'Reserva 1006',
    isTentative: true,
    countdownUntil: '2026-12-04T09:00:00Z',
  },
]

export const PREVIEW_MARKERS: readonly TimelineDayMarker[] = [
  { date: '2026-12-08', kind: 'holiday', label: 'Feriado local' },
  { date: '2026-12-14', kind: 'closed', label: 'Fechado' },
  { date: '2026-12-25', kind: 'holiday', label: 'Natal' },
]

export function buildStressData(): { resources: TimelineResource[]; items: TimelineItem[] } {
  const resources = Array.from({ length: 50 }, (_, index) => ({ id: `r${index}`, label: `Unidade ${index + 1}` }))
  const items = resources.flatMap((resource, index) =>
    [0, 1, 2, 3].map((slot) => ({
      id: `${resource.id}-${slot}`,
      resourceId: resource.id,
      start: `2026-12-${String(1 + slot * 7 + (index % 3)).padStart(2, '0')}`,
      end: `2026-12-${String(4 + slot * 7 + (index % 3)).padStart(2, '0')}`,
      status: PREVIEW_STATUSES[(index + slot) % PREVIEW_STATUSES.length]?.key ?? 'confirmed',
      label: `Reserva ${index}-${slot}`,
    })),
  )
  return { resources, items }
}
