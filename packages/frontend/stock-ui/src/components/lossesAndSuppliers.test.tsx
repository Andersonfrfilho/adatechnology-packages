/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import { RecipesProvider, type RecipesApi } from '@adatechnology/recipes-ui'
import type { LossReport, StockBatch, StockLevelView } from '@adatechnology/stock-contracts'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { barHeights, resolvePeriod } from '../lib/lossReport'
import { StockProvider } from '../providers/StockProvider'
import type { StockApi } from '../providers/types'
import { IngredientSuppliersSection } from './IngredientSuppliersSection'
import { LossReportWorkspace } from './LossReportWorkspace'
import { LossTrend } from './LossTrend'
import { BatchesTable } from './StockHistory'
import { StockMovementForm } from './StockMovementForm'
import { SupplierDialog } from './SupplierDialog'
import { SuppliersWorkspace } from './SuppliersWorkspace'

const recipesApi: RecipesApi = {
  listIngredients: async () => ({ data: [], pagination: { total: 0, page: 1, pageSize: 20, totalPages: 1 } }),
  getRecipe: async () => null,
}

const LEVEL: StockLevelView = {
  ingredientId: 'i1',
  ingredientName: 'Farinha',
  unit: 'kg',
  quantity: '2.0000',
  minimumQuantity: null,
  isBelowMinimum: false,
  updatedAt: '2026-03-10T12:00:00.000Z',
}

const baseApi: StockApi = {
  listLevels: async () => ({ data: [LEVEL], pagination: { total: 1, page: 1, pageSize: 20, totalPages: 1 } }),
  getLevel: async () => LEVEL,
  listBatches: async () => ({ data: [], pagination: { total: 0, page: 1, pageSize: 50, totalPages: 1 } }),
  listMovements: async () => ({ data: [], pagination: { total: 0, page: 1, pageSize: 10, totalPages: 1 } }),
}

const render = (node: ReactNode, api: StockApi = baseApi) =>
  renderToStaticMarkup(
    <RecipesProvider api={recipesApi}>
      <StockProvider api={api}>{node}</StockProvider>
    </RecipesProvider>,
  )

const REPORT: LossReport = {
  period: {
    from: '2026-03-01T03:00:00.000Z',
    to: '2026-03-11T03:00:00.000Z',
    timeZone: 'America/Sao_Paulo',
    bucket: 'day',
  },
  totals: {
    valueCents: 1250,
    movementCount: 3,
    unvaluedMovementCount: 1,
    byCategory: [{ category: 'expired', valueCents: 1250, movementCount: 3 }],
  },
  series: [
    { bucket: '2026-03-09', valueCents: 250, movementCount: 1 },
    { bucket: '2026-03-10', valueCents: 1000, movementCount: 2 },
  ],
  rows: [
    {
      ingredientId: 'i1',
      ingredientName: 'Farinha',
      category: 'expired',
      unit: 'kg',
      quantity: '2.5000',
      valueCents: 1250,
      movementCount: 3,
      unvaluedMovementCount: 1,
    },
  ],
  pagination: { total: 1, page: 1, pageSize: 20, totalPages: 1 },
}

describe('período do relatório', () => {
  it('atalho termina no fim de hoje; datas digitadas incluem o último dia; inválido não busca', () => {
    const now = new Date(2026, 2, 10, 15, 30)
    const seven = resolvePeriod({ preset: '7', fromText: '', toText: '', now })
    expect(new Date(seven!.to).getTime()).toBe(new Date(2026, 2, 11).getTime())
    expect(new Date(seven!.from).getTime()).toBe(new Date(2026, 2, 4).getTime())
    const custom = resolvePeriod({ preset: 'custom', fromText: '01/03/2026', toText: '10/03/2026', now })
    expect(new Date(custom!.to).getTime()).toBe(new Date(2026, 2, 11).getTime())
    expect(resolvePeriod({ preset: 'custom', fromText: '31/02/2026', toText: '10/03/2026', now })).toBeUndefined()
    expect(resolvePeriod({ preset: 'custom', fromText: '10/03/2026', toText: '01/03/2026', now })).toBeUndefined()
  })

  it('barras proporcionais ao maior valor, sobra sem barra', () => {
    expect(
      barHeights([
        { bucket: 'a', valueCents: 500, movementCount: 1 },
        { bucket: 'b', valueCents: 1000, movementCount: 1 },
        { bucket: 'c', valueCents: -200, movementCount: 1 },
      ]),
    ).toEqual([50, 100, 0])
    expect(barHeights([{ bucket: 'a', valueCents: 0, movementCount: 0 }])).toEqual([0])
  })
})

describe('telas novas', () => {
  it('perdas só existem com a API; tendência com rótulo acessível e valor em reais', () => {
    expect(render(<LossReportWorkspace />)).toBe('')
    const html = render(<LossReportWorkspace />, { ...baseApi, getLossReport: async () => REPORT })
    expect(html).toContain('Perdas e diferenças')
    expect(html).toContain('30 dias')
    expect(html).not.toContain('<select')
    expect(html).not.toContain('type="date"')
    const trend = render(<LossTrend series={REPORT.series} />)
    expect(trend).toContain('<svg')
    expect(trend).toContain('R$')
  })

  it('baixar vencido só no lote vencido com saldo e só com a API', () => {
    const expired: StockBatch = {
      id: 'b1',
      ingredientId: 'i1',
      batchCode: 'L-1',
      unit: 'kg',
      quantity: '2.0000',
      remainingQuantity: '0.5000',
      costPerUnit: null,
      expiresAt: '2026-03-01T00:00:00.000Z',
      receivedAt: '2026-02-01T00:00:00.000Z',
    }
    const now = new Date('2026-03-10T00:00:00Z').getTime()
    expect(render(<BatchesTable batches={[expired]} now={now} />)).not.toContain('Baixar vencido')
    const api = { ...baseApi, writeOffExpired: async () => ({ writtenOff: [], alreadyWrittenOff: 0, hasMore: false }) }
    expect(render(<BatchesTable batches={[expired]} now={now} />, api)).toContain('aria-label="Baixar vencido"')
    expect(
      render(<BatchesTable batches={[{ ...expired, remainingQuantity: '0.0000' }]} now={now} />, api),
    ).not.toContain('aria-label="Baixar vencido"')
    expect(
      render(<BatchesTable batches={[{ ...expired, writtenOffAt: '2026-03-02T00:00:00.000Z' }]} now={now} />, api),
    ).toContain('Baixado')
  })

  it('fornecedor na entrada e categoria na perda só quando a API oferece', () => {
    const api: StockApi = {
      ...baseApi,
      receiveBatch: async () => LEVEL,
      recordLoss: async () => LEVEL,
      listSuppliers: async () => ({ data: [], pagination: { total: 0, page: 1, pageSize: 100, totalPages: 1 } }),
    }
    expect(render(<StockMovementForm level={LEVEL} batches={[]} onRecorded={() => undefined} />, api)).toContain(
      'Fornecedor',
    )
    expect(
      render(<StockMovementForm level={LEVEL} batches={[]} onRecorded={() => undefined} />, {
        ...baseApi,
        receiveBatch: async () => LEVEL,
      }),
    ).not.toContain('Fornecedor')
  })

  it('fornecedores: busca com rótulo, exportar e novo; formulário sem controle nativo', () => {
    expect(render(<SuppliersWorkspace />)).toBe('')
    const api: StockApi = {
      ...baseApi,
      listSuppliers: async () => ({ data: [], pagination: { total: 0, page: 1, pageSize: 20, totalPages: 1 } }),
      createSupplier: async () => {
        throw new Error('não usado')
      },
    }
    const html = render(<SuppliersWorkspace />, api)
    expect(html).toContain('Buscar')
    expect(html).toContain('Exportar')
    expect(html).toContain('Novo fornecedor')
    const dialog = render(<SupplierDialog onSaved={() => undefined} onCancel={() => undefined} />, api)
    expect(dialog).toContain('CPF ou CNPJ')
    expect(dialog).not.toContain('<select')
    expect(dialog).not.toContain('type="checkbox"')
  })

  it('preferidos do insumo só com a API', () => {
    expect(render(<IngredientSuppliersSection ingredientId="i1" />)).toBe('')
    expect(
      render(<IngredientSuppliersSection ingredientId="i1" />, { ...baseApi, listIngredientSuppliers: async () => [] }),
    ).toContain('Fornecedores preferidos')
  })
})
