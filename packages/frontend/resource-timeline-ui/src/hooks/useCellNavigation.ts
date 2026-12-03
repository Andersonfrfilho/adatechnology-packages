/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Células de criação: um só ponto de tabulação; as setas movem o foco (`data-cell="linha:coluna"`).
 */

import { useState, type FocusEvent, type KeyboardEvent } from 'react'

const ARROW_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

export type CellNavigation = {
  readonly activeCell: string
  readonly handleFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

const FIRST_CELL = '0:0'

function clampCell(cell: string, rowCount: number, columnCount: number): string {
  const [row = 0, column = 0] = cell.split(':').map(Number)
  return row < rowCount && column < columnCount ? cell : FIRST_CELL
}

/** A célula ativa some quando a grade encolhe (mês para semana): volta para 0:0 em vez de zerar os pontos de tabulação. */
export function useCellNavigation(rowCount: number, columnCount: number): CellNavigation {
  const [storedCell, setActiveCell] = useState(FIRST_CELL)
  const activeCell = clampCell(storedCell, rowCount, columnCount)

  function handleFocus(event: FocusEvent<HTMLDivElement>): void {
    const cell = (event.target as HTMLElement).dataset['cell']
    if (cell) setActiveCell(cell)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const step = ARROW_STEPS[event.key]
    const current = (event.target as HTMLElement).dataset['cell']
    if (!step || !current) return
    const [row = 0, column = 0] = current.split(':').map(Number)
    const next = `${row + step[0]}:${column + step[1]}`
    const target = event.currentTarget.querySelector<HTMLElement>(`[data-cell="${next}"]`)
    if (!target) return
    event.preventDefault()
    setActiveCell(next)
    target.focus()
  }

  return { activeCell, handleFocus, handleKeyDown }
}
