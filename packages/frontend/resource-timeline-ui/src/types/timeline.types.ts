/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Datas são "somente data" (`YYYY-MM-DD`, sem fuso). `end` de um item é exclusivo: uma reserva de 5 a 8
 * ocupa as noites 5, 6 e 7.
 */

export type TimelineView = 'month' | 'week'

export type TimelineResource = {
  readonly id: string
  readonly label: string
  readonly group?: string
}

export type TimelineItem = {
  readonly id: string
  readonly resourceId: string
  readonly start: string
  readonly end: string
  /** Chave de `statuses`: define cor e legenda. */
  readonly status: string
  readonly label: string
  readonly tooltip?: string
  /** Instante ISO: mostra o tempo restante (pré-reserva que expira). */
  readonly countdownUntil?: string
  readonly isTentative?: boolean
}

export type TimelineStatus = {
  readonly key: string
  readonly label: string
  /** Classe do host que define `--rtl-status-color`. Padrão: `rtl-status--<key>`. */
  readonly className?: string
}

export type TimelineDayMarker = {
  readonly date: string
  /** Ex.: `holiday`, `closed`. Vira a classe `rtl-marker--<kind>`. */
  readonly kind: string
  readonly label: string
}

/** `end` exclusivo. */
export type TimelineRange = {
  readonly start: string
  readonly end: string
}
