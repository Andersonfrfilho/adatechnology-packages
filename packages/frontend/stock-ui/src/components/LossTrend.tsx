/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Tendência em barras SVG (sem biblioteca de gráfico): cada período uma barra, valor no `title` (mouse) e a mesma
 * série em lista para leitor de tela.
 */

import { formatCents, useRecipesText } from '@adatechnology/recipes-ui'
import type { LossReport } from '@adatechnology/stock-contracts'

import { formatLocalDate } from '../lib/date'
import { barHeights } from '../lib/lossReport'
import { useStockText } from '../providers/StockProvider'

const BAR_WIDTH = 10
const BAR_GAP = 2
const CHART_HEIGHT = 100

export function LossTrend({ series }: { readonly series: LossReport['series'] }) {
  const { messages, format } = useStockText()
  const { locale, currency } = useRecipesText()
  if (series.length === 0) return null
  const heights = barHeights(series)
  const width = series.length * (BAR_WIDTH + BAR_GAP)
  const describe = (index: number) => {
    const point = series[index]
    if (!point) return ''
    return format('trendBar', {
      bucket: formatLocalDate({ value: point.bucket, locale }),
      value: formatCents({ cents: point.valueCents, locale, currency }),
    })
  }
  return (
    <figure className="arc-section ast-trend">
      <figcaption className="arc-subtitle" id="ast-trend-title">
        {messages.trendTitle}
      </figcaption>
      <svg
        className="ast-trend-chart"
        viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {heights.map((height, index) => (
          <rect
            key={series[index]?.bucket ?? index}
            className="ast-trend-bar"
            x={index * (BAR_WIDTH + BAR_GAP)}
            y={CHART_HEIGHT - height}
            width={BAR_WIDTH}
            height={height}
          >
            <title>{describe(index)}</title>
          </rect>
        ))}
      </svg>
      <ol className="arc-visually-hidden" aria-labelledby="ast-trend-title">
        {series.map((point, index) => (
          <li key={point.bucket}>{describe(index)}</li>
        ))}
      </ol>
    </figure>
  )
}
