/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Barra de um item na grade. O posicionamento (coluna, faixa) é a única coisa dinâmica e vai em estilo
 * inline; cor e aparência vêm só de classes.
 */

import { describeItem } from '../lib/itemText'
import type { PositionedBar } from '../lib/layout'
import { resolveStatus, statusClassName, useTimelineContext, useTimelineText } from '../providers/TimelineContext'
import type { TimelineItem } from '../types/timeline.types'
import { ItemCountdown } from './ItemCountdown'
import { Tooltip } from './Tooltip'

/** Primeira coluna da linha é a do recurso; os dias começam na 2. */
const FIRST_DAY_COLUMN = 2

export type ItemBarProps = {
  readonly bar: PositionedBar
  readonly onItemClick?: (item: TimelineItem) => void
}

export function ItemBar({ bar, onItemClick }: ItemBarProps) {
  const { statuses, locale } = useTimelineContext()
  const text = useTimelineText()
  const { item } = bar
  const status = resolveStatus(statuses, item.status)
  const summary = describeItem({ item, status, locale, text })
  const classes = [
    'rtl-bar',
    statusClassName(status),
    item.isTentative ? 'rtl-bar--tentative' : '',
    bar.isClippedStart ? 'rtl-bar--clipped-start' : '',
    bar.isClippedEnd ? 'rtl-bar--clipped-end' : '',
  ].filter(Boolean)

  return (
    <Tooltip
      text={item.tooltip ?? summary}
      labelText={summary}
      wrapperClassName="rtl-bar-slot"
      wrapperStyle={{
        gridColumn: `${bar.startIndex + FIRST_DAY_COLUMN} / ${bar.endIndex + FIRST_DAY_COLUMN}`,
        gridRow: bar.lane + 1,
      }}
    >
      <button type="button" className={classes.join(' ')} aria-label={summary} onClick={() => onItemClick?.(item)}>
        <span className="rtl-bar-label">{item.label}</span>
        {item.countdownUntil ? <ItemCountdown until={item.countdownUntil} /> : null}
      </button>
    </Tooltip>
  )
}
