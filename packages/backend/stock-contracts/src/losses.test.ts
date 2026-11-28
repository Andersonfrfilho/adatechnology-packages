/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { bucketOfLocalDate, listBuckets, localDateIn } from './reportBuckets'
import {
  createSupplierSchema,
  ingredientSupplierSchema,
  lossReportQuerySchema,
  receiveBatchSchema,
  recordLossSchema,
  updateSupplierSchema,
} from './schemas'

const INGREDIENT = '33333333-3333-4333-8333-333333333333'

describe('categoria da perda', () => {
  it('é opcional (compatível com 0.1) e recusa a do inventário ou desconhecida', () => {
    expect(recordLossSchema.parse({ ingredientId: INGREDIENT, quantity: '1', reason: 'r' }).category).toBeUndefined()
    expect(
      recordLossSchema.parse({ ingredientId: INGREDIENT, quantity: '1', reason: 'r', category: 'theft' }).category,
    ).toBe('theft')
    expect(
      recordLossSchema.safeParse({ ingredientId: INGREDIENT, quantity: '1', reason: 'r', category: 'count_difference' })
        .success,
    ).toBe(false)
    expect(
      recordLossSchema.safeParse({ ingredientId: INGREDIENT, quantity: '1', reason: 'r', category: 'x' }).success,
    ).toBe(false)
  })

  it('entrada aceita fornecedor opcional', () => {
    expect(
      receiveBatchSchema.parse({ ingredientId: INGREDIENT, quantity: '1', batchCode: 'L' }).supplierId,
    ).toBeUndefined()
    expect(
      receiveBatchSchema.safeParse({ ingredientId: INGREDIENT, quantity: '1', batchCode: 'L', supplierId: 'x' })
        .success,
    ).toBe(false)
  })
})

describe('consulta do relatório', () => {
  it('padrões e lista de categorias', () => {
    const query = lossReportQuerySchema.parse({ category: 'expired,theft' })
    expect(query).toMatchObject({
      bucket: 'day',
      sort: 'value',
      order: 'desc',
      page: 1,
      category: ['expired', 'theft'],
    })
  })

  it('recusa fuso inexistente, categoria desconhecida e período invertido', () => {
    expect(lossReportQuerySchema.safeParse({ timeZone: 'Marte/Base' }).success).toBe(false)
    expect(lossReportQuerySchema.safeParse({ category: 'expired,nope' }).success).toBe(false)
    expect(lossReportQuerySchema.safeParse({ from: '2026-03-10T00:00:00Z', to: '2026-03-01T00:00:00Z' }).success).toBe(
      false,
    )
  })
})

describe('períodos da série', () => {
  it('dia civil no fuso, segunda-feira da semana, dia 1 do mês', () => {
    // 02:00 UTC do dia 10 ainda é dia 9 em São Paulo.
    expect(localDateIn({ instant: new Date('2026-03-10T02:00:00Z'), timeZone: 'America/Sao_Paulo' })).toBe('2026-03-09')
    expect(bucketOfLocalDate({ localDate: '2026-03-12', bucket: 'week' })).toBe('2026-03-09')
    expect(bucketOfLocalDate({ localDate: '2026-03-09', bucket: 'week' })).toBe('2026-03-09')
    expect(bucketOfLocalDate({ localDate: '2026-03-15', bucket: 'week' })).toBe('2026-03-09')
    expect(bucketOfLocalDate({ localDate: '2026-03-12', bucket: 'month' })).toBe('2026-03-01')
  })

  it('lista sem buracos', () => {
    expect(listBuckets({ fromLocalDate: '2026-01-30', toLocalDate: '2026-02-02', bucket: 'day' })).toEqual([
      '2026-01-30',
      '2026-01-31',
      '2026-02-01',
      '2026-02-02',
    ])
    expect(listBuckets({ fromLocalDate: '2026-01-15', toLocalDate: '2026-03-02', bucket: 'month' })).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
    ])
  })
})

describe('fornecedor', () => {
  it('normaliza documento, vazio vira null e e-mail em minúsculas', () => {
    const data = createSupplierSchema.parse({
      name: '  Distribuidora Exemplo ',
      document: '12.345.678/0001-95',
      email: 'Compras@Exemplo.com',
      phone: '',
    })
    expect(data).toMatchObject({
      name: 'Distribuidora Exemplo',
      document: '12345678000195',
      email: 'compras@exemplo.com',
      phone: null,
      contactName: null,
      isActive: true,
      notes: '',
    })
    expect(createSupplierSchema.safeParse({ name: 'X', document: '123' }).success).toBe(false)
    expect(createSupplierSchema.safeParse({ name: 'X', email: 'nao-email' }).success).toBe(false)
  })

  it('alteração só do enviado; vazio limpa', () => {
    expect(updateSupplierSchema.parse({ isActive: false })).toEqual({
      isActive: false,
      document: undefined,
      contactName: undefined,
      email: undefined,
      phone: undefined,
    } as never)
    expect(updateSupplierSchema.parse({ phone: '' }).phone).toBeNull()
    expect(updateSupplierSchema.safeParse({}).success).toBe(false)
  })

  it('vínculo com insumo: embalagem e prioridade', () => {
    expect(ingredientSupplierSchema.parse({ packSize: '25', packUnit: 'kg' })).toMatchObject({
      packSize: '25.0000',
      packUnit: 'kg',
      priority: 0,
      supplierSku: null,
    })
    expect(ingredientSupplierSchema.safeParse({ packSize: '0' }).success).toBe(false)
  })
})
