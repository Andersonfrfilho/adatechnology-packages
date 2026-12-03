/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { buildChannelInventory } from './buildChannelInventory'
import type { ArrivalStay, BuildChannelInventoryParams } from './channelInventory.types'

// Quarta 2027-01-06 … domingo 2027-01-10. Temporada: entra qua/qui/sex, sai sempre no domingo.
const WEDNESDAY = '2027-01-06'
const THURSDAY = '2027-01-07'
const FRIDAY = '2027-01-08'
const SATURDAY = '2027-01-09'
const SUNDAY = '2027-01-10'
const NEXT_MONDAY = '2027-01-11'

const PRO_RATA: ArrivalStay[] = [
  { arrival: WEDNESDAY, nights: 4, isFixedLength: true, totalCents: 900_000 },
  { arrival: THURSDAY, nights: 3, isFixedLength: true, totalCents: 675_000 },
  { arrival: FRIDAY, nights: 2, isFixedLength: true, totalCents: 450_000 },
]

function build(overrides: Partial<BuildChannelInventoryParams> = {}) {
  return buildChannelInventory({
    fromDate: WEDNESDAY,
    untilDate: NEXT_MONDAY,
    stays: PRO_RATA,
    occupiedUnits: new Map(),
    ...overrides,
  })
}

function day(plan: ReturnType<typeof build>, date: string) {
  const found = plan.days.find((entry) => entry.date === date)
  if (!found) throw new Error(`sem o dia ${date}`)
  return found
}

describe('buildChannelInventory', () => {
  it('dias de entrada, duração fixa e saída só no domingo', () => {
    const plan = build()
    expect(day(plan, WEDNESDAY)).toMatchObject({ closedToArrival: false, minStay: 4, maxStay: 4 })
    expect(day(plan, FRIDAY)).toMatchObject({ closedToArrival: false, minStay: 2, maxStay: 2, closedToDeparture: true })
    expect(day(plan, SATURDAY)).toMatchObject({ closedToArrival: true, minStay: undefined })
    expect(day(plan, SUNDAY)).toMatchObject({ closedToArrival: true, closedToDeparture: false })
  })

  it('preço pro rata vira a mesma diária e fecha em toda entrada', () => {
    const plan = build()
    for (const date of [WEDNESDAY, THURSDAY, FRIDAY, SATURDAY]) expect(day(plan, date).priceCents).toBe(225_000)
    expect(day(plan, SUNDAY).priceCents).toBeUndefined()
    expect(plan.priceMismatches).toEqual([])
  })

  it('preço fixo que não cresce com as noites aparece como divergência', () => {
    const flat = PRO_RATA.map((stay) => ({ ...stay, totalCents: 450_000 }))
    const plan = build({ stays: flat })
    expect(plan.priceMismatches.map((mismatch) => mismatch.arrival)).toEqual([WEDNESDAY, THURSDAY])
    expect(plan.priceMismatches[0]).toMatchObject({ productCents: 450_000, nights: 4 })
  })

  it('ocupação, várias unidades, fechado e folga na saída', () => {
    const plan = build({
      unitCount: 2,
      occupiedUnits: new Map([
        [THURSDAY, 1],
        [FRIDAY, 3],
      ]),
      closedDates: new Set([SATURDAY]),
      noDepartureDates: new Set([SUNDAY]),
    })
    expect(day(plan, WEDNESDAY).available).toBe(2)
    expect(day(plan, THURSDAY).available).toBe(1)
    expect(day(plan, FRIDAY).available).toBe(0)
    expect(day(plan, SATURDAY)).toMatchObject({ available: 0, closed: true })
    expect(day(plan, SUNDAY).closedToDeparture).toBe(true)
  })

  it('estadia flexível libera a saída a partir do mínimo', () => {
    const plan = build({ stays: [{ arrival: WEDNESDAY, nights: 2, isFixedLength: false, totalCents: 40_000 }] })
    expect(day(plan, WEDNESDAY)).toMatchObject({ minStay: 2, maxStay: undefined })
    expect(day(plan, THURSDAY).closedToDeparture).toBe(true)
    expect(day(plan, FRIDAY).closedToDeparture).toBe(false)
    expect(day(plan, SUNDAY).closedToDeparture).toBe(false)
  })

  it('recusa estadia inválida ou repetida', () => {
    expect(() => build({ stays: [{ arrival: WEDNESDAY, nights: 0, isFixedLength: true, totalCents: 1 }] })).toThrow(
      'noites',
    )
    const [first] = PRO_RATA
    if (!first) throw new Error('fixture vazia')
    expect(() => build({ stays: [first, first] })).toThrow('mesma entrada')
  })
})
