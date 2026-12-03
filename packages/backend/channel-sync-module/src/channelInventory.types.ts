/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ChannelDayInventory, CivilDate } from '@adatechnology/scheduling-contracts'

/**
 * Uma estadia que o produto vende para uma entrada em `arrival`, com o preço que o site cobraria. A regra
 * de negócio (temporada, perfil, pacote) fica no produto: aqui chega só o resultado.
 */
export type ArrivalStay = {
  readonly arrival: CivilDate
  readonly nights: number
  /** A saída é fixa (ex.: sempre no domingo): vira estadia máxima igual à mínima. */
  readonly isFixedLength: boolean
  readonly totalCents: number
}

/** Os portais somam diárias; um preço por estadia pode não fechar igual para toda entrada. */
export type ChannelPriceMismatch = {
  readonly arrival: CivilDate
  readonly nights: number
  readonly productCents: number
  readonly channelCents: number
}

export type BuildChannelInventoryParams = {
  /** Primeiro dia (inclusivo) e último (exclusivo) enviados ao channel manager. */
  readonly fromDate: CivilDate
  readonly untilDate: CivilDate
  /**
   * Toda estadia que o produto vende, incluindo entradas até 30 dias antes e depois da janela: elas decidem a
   * diária e a saída nas pontas.
   */
  readonly stays: readonly ArrivalStay[]
  /** Unidades iguais do quarto (chalé avulso = 1). */
  readonly unitCount?: number | undefined
  /** Quantas unidades já estão tomadas em cada noite (reserva confirmada, pré-reserva, bloqueio, portal). */
  readonly occupiedUnits: ReadonlyMap<CivilDate, number>
  /** Dias fechados para tudo (reforma, data bloqueada). */
  readonly closedDates?: ReadonlySet<CivilDate> | undefined
  /** Dias em que ninguém pode sair (folga da equipe na saída). */
  readonly noDepartureDates?: ReadonlySet<CivilDate> | undefined
}

export type ChannelInventoryPlan = {
  readonly days: readonly ChannelDayInventory[]
  readonly priceMismatches: readonly ChannelPriceMismatch[]
}
