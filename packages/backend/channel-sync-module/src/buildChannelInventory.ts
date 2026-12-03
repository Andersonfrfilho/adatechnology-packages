/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Estadias do produto → o que um portal entende: diária por noite, estadia mínima e máxima, sem entrada, sem
 * saída e fechado. A noite pega o preço da menor estadia que a cobre (o pacote de fim de semana vence o longo
 * do meio da semana); toda entrada cujo total no portal se afasta do preço do produto é apontada, nunca escondida.
 */

import type { ChannelDayInventory, CivilDate } from '@adatechnology/scheduling-contracts'

import type {
  ArrivalStay,
  BuildChannelInventoryParams,
  ChannelInventoryPlan,
  ChannelPriceMismatch,
} from './channelInventory.types'
import { addDays, listDates } from './civilDates'

function nightsOf(stay: ArrivalStay): CivilDate[] {
  return Array.from({ length: stay.nights }, (_, index) => addDays(stay.arrival, index))
}

function nightlyPrices(stays: readonly ArrivalStay[]): Map<CivilDate, number> {
  const chosen = new Map<CivilDate, ArrivalStay>()
  for (const stay of stays) {
    for (const night of nightsOf(stay)) {
      const current = chosen.get(night)
      if (!current || stay.nights < current.nights) chosen.set(night, stay)
    }
  }
  return new Map([...chosen].map(([night, stay]) => [night, Math.round(stay.totalCents / stay.nights)]))
}

// Arredondar a diária move o total em até um centavo por noite: só diferença maior é divergência.
function findMismatches(params: {
  readonly stays: readonly ArrivalStay[]
  readonly prices: ReadonlyMap<CivilDate, number>
}): ChannelPriceMismatch[] {
  return params.stays.flatMap((stay) => {
    const channelCents = nightsOf(stay).reduce((sum, night) => sum + (params.prices.get(night) ?? 0), 0)
    if (Math.abs(channelCents - stay.totalCents) <= stay.nights) return []
    return [{ arrival: stay.arrival, nights: stay.nights, productCents: stay.totalCents, channelCents }]
  })
}

// Dá para sair num dia quando alguma estadia fixa termina nele ou uma flexível já poderia ter terminado.
function buildDepartureCheck(params: BuildChannelInventoryParams): (date: CivilDate) => boolean {
  const ends = (stay: ArrivalStay): CivilDate => addDays(stay.arrival, stay.nights)
  const fixedEnds = new Set(params.stays.filter((stay) => stay.isFixedLength).map(ends))
  const earliestFlexibleEnd = params.stays
    .filter((stay) => !stay.isFixedLength)
    .map(ends)
    .sort()[0]
  return (date) => {
    if (params.noDepartureDates?.has(date)) return false
    return fixedEnds.has(date) || (earliestFlexibleEnd !== undefined && date >= earliestFlexibleEnd)
  }
}

function assertStays(stays: readonly ArrivalStay[]): void {
  const arrivals = new Set<CivilDate>()
  for (const stay of stays) {
    if (!Number.isInteger(stay.nights) || stay.nights < 1) throw new RangeError(`noites inválidas em ${stay.arrival}`)
    if (!Number.isInteger(stay.totalCents) || stay.totalCents < 0)
      throw new RangeError(`preço inválido em ${stay.arrival}`)
    if (arrivals.has(stay.arrival)) throw new RangeError(`duas estadias para a mesma entrada: ${stay.arrival}`)
    arrivals.add(stay.arrival)
  }
}

export function buildChannelInventory(params: BuildChannelInventoryParams): ChannelInventoryPlan {
  assertStays(params.stays)
  const unitCount = params.unitCount ?? 1
  const prices = nightlyPrices(params.stays)
  const canDepart = buildDepartureCheck(params)
  const stayByArrival = new Map(params.stays.map((stay) => [stay.arrival, stay]))
  const days = listDates(params.fromDate, params.untilDate).map((date): ChannelDayInventory => {
    const closed = params.closedDates?.has(date) ?? false
    const stay = stayByArrival.get(date)
    const free = Math.max(unitCount - (params.occupiedUnits.get(date) ?? 0), 0)
    return {
      date,
      available: closed ? 0 : free,
      closed,
      priceCents: prices.get(date),
      minStay: stay?.nights,
      maxStay: stay?.isFixedLength ? stay.nights : undefined,
      closedToArrival: stay === undefined,
      closedToDeparture: !canDepart(date),
    }
  })
  const windowStays = params.stays.filter((stay) => stay.arrival >= params.fromDate && stay.arrival < params.untilDate)
  return { days, priceMismatches: findMismatches({ stays: windowStays, prices }) }
}
