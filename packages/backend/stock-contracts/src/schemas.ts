/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  decimalSchema,
  positiveDecimalSchema,
  productIdSchema,
  RECIPE_UNITS,
  type RecipeUnit,
} from '@adatechnology/recipe-contracts'
import { z } from 'zod'

import {
  LOSS_CATEGORIES,
  LOSS_REPORT_SORT,
  LOSS_REPORT_SORTS,
  RECORDABLE_LOSS_CATEGORIES,
  REPORT_BUCKET,
  REPORT_BUCKETS,
  type LossCategory,
  type LossReportSort,
  type RecordableLossCategory,
  type ReportBucket,
} from './losses.types'
import { MOVEMENT_KINDS, type MovementKind } from './stock.types'
import { SORT_ORDER, SUPPLIER_SORT, SUPPLIER_SORTS, type SupplierSort } from './suppliers.types'

export const STOCK_LIMITS = {
  REASON: 255,
  BATCH_CODE: 100,
  NOTE: 1000,
  PAGE_SIZE: 100,
  ORDER_LINES: 500,
  LINE_KEY: 128,
  SOURCE_KEY: 300,
  INVENTORY_LINES: 2000,
  EXPIRY_DAYS: 365,
  REPORT_DAYS: 400,
  SUPPLIER_NAME: 160,
  SUPPLIER_DOCUMENT: 20,
  SUPPLIER_CONTACT: 120,
  SUPPLIER_EMAIL: 254,
  SUPPLIER_PHONE: 30,
  SUPPLIER_SKU: 100,
  SEARCH: 100,
  PRIORITY: 1000,
} as const

const unitSchema = z.enum(RECIPE_UNITS as [RecipeUnit, ...RecipeUnit[]])
const reasonSchema = z.string().trim().min(1).max(STOCK_LIMITS.REASON)
const pageShape = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(STOCK_LIMITS.PAGE_SIZE).default(20),
}

export const receiveBatchSchema = z.object({
  ingredientId: z.string().uuid(),
  quantity: positiveDecimalSchema,
  /** Ausente: unidade do insumo. Compatível é convertida (recebeu 5 kg de um insumo em g). */
  unit: unitSchema.optional(),
  batchCode: z.string().trim().min(1).max(STOCK_LIMITS.BATCH_CODE),
  costPerUnit: decimalSchema.nullable().optional(),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  reason: z.string().trim().max(STOCK_LIMITS.REASON).optional(),
  /** Fornecedor da empresa (`/suppliers`); de outra empresa = 404. */
  supplierId: z.string().uuid().nullable().optional(),
  /**
   * Chave de idempotência (0.3+), ex.: `purchase-receipt:<recebimento>:<linha>`. A mesma chave de novo não dá entrada
   * outra vez (devolve o saldo como está). Mesma tabela da baixa por pedido.
   */
  sourceKey: z.string().trim().min(1).max(STOCK_LIMITS.SOURCE_KEY).optional(),
})
export type ReceiveBatchInput = z.input<typeof receiveBatchSchema>
export type ReceiveBatchData = z.output<typeof receiveBatchSchema>

export const ADJUST_DIRECTION = { INCREASE: 'increase', DECREASE: 'decrease' } as const
export type AdjustDirection = (typeof ADJUST_DIRECTION)[keyof typeof ADJUST_DIRECTION]

export const adjustStockSchema = z.object({
  ingredientId: z.string().uuid(),
  direction: z.enum([ADJUST_DIRECTION.INCREASE, ADJUST_DIRECTION.DECREASE]),
  quantity: positiveDecimalSchema,
  unit: unitSchema.optional(),
  reason: reasonSchema,
})
export type AdjustStockInput = z.input<typeof adjustStockSchema>
export type AdjustStockData = z.output<typeof adjustStockSchema>

export const recordLossSchema = z.object({
  ingredientId: z.string().uuid(),
  quantity: positiveDecimalSchema,
  unit: unitSchema.optional(),
  /** Perda de um lote certo (venceu); sem lote, sai dos que vencem antes. */
  batchId: z.string().uuid().optional(),
  reason: reasonSchema,
  /** Ausente: `other`. `count_difference` é só do inventário. */
  category: z.enum(RECORDABLE_LOSS_CATEGORIES as [RecordableLossCategory, ...RecordableLossCategory[]]).optional(),
})
export type RecordLossInput = z.input<typeof recordLossSchema>
export type RecordLossData = z.output<typeof recordLossSchema>

export const setMinimumSchema = z.object({ minimumQuantity: decimalSchema.nullable() })
export type SetMinimumData = z.output<typeof setMinimumSchema>

export const orderLineSchema = z.object({
  /** Estável por linha do pedido (id do item): a mesma chave nunca baixa duas vezes. */
  lineKey: z.string().trim().min(1).max(STOCK_LIMITS.LINE_KEY),
  productId: productIdSchema,
  quantity: positiveDecimalSchema,
})

export const deductOrderSchema = z.object({
  orderId: z.string().trim().min(1).max(STOCK_LIMITS.LINE_KEY),
  lines: z.array(orderLineSchema).min(1).max(STOCK_LIMITS.ORDER_LINES),
})
export type DeductOrderInput = z.input<typeof deductOrderSchema>
export type DeductOrderData = z.output<typeof deductOrderSchema>

export const listLevelsQuerySchema = z.object({
  ...pageShape,
  belowMinimum: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
})
export type ListLevelsQuery = z.output<typeof listLevelsQuerySchema>

function csvKinds() {
  return z
    .string()
    .trim()
    .min(1)
    .max(100)
    .transform((raw) => raw.split(',').map((value) => value.trim()))
    .refine((list): list is MovementKind[] =>
      list.every((value) => (MOVEMENT_KINDS as readonly string[]).includes(value)),
    )
    .optional()
}

export const listMovementsQuerySchema = z.object({
  ...pageShape,
  ingredientId: z.string().uuid().optional(),
  kind: csvKinds(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
})
export type ListMovementsQuery = z.output<typeof listMovementsQuerySchema>

export const listBatchesQuerySchema = z.object({
  ...pageShape,
  ingredientId: z.string().uuid().optional(),
  /** Só lotes com saldo. Padrão: sim. */
  onlyWithRemaining: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default('true'),
  expiringWithinDays: z.coerce.number().int().min(0).max(STOCK_LIMITS.EXPIRY_DAYS).optional(),
})
export type ListBatchesQuery = z.output<typeof listBatchesQuerySchema>

export const openInventorySchema = z.object({
  /** Ausente ou vazio: todos os insumos com nível na empresa. */
  ingredientIds: z.array(z.string().uuid()).max(STOCK_LIMITS.INVENTORY_LINES).optional(),
  note: z.string().trim().max(STOCK_LIMITS.NOTE).default(''),
})
export type OpenInventoryData = z.output<typeof openInventorySchema>

export const recordCountsSchema = z.object({
  counts: z
    .array(z.object({ ingredientId: z.string().uuid(), countedQuantity: decimalSchema.nullable() }))
    .min(1)
    .max(STOCK_LIMITS.INVENTORY_LINES),
})
export type RecordCountsData = z.output<typeof recordCountsSchema>

export const listInventoriesQuerySchema = z.object({ ...pageShape })
export type ListInventoriesQuery = z.output<typeof listInventoriesQuerySchema>

export const stockLevelsLookupSchema = z.object({
  ingredientIds: z.array(z.string().uuid()).min(1).max(STOCK_LIMITS.INVENTORY_LINES),
})
export type StockLevelsLookupData = z.output<typeof stockLevelsLookupSchema>

const optionalDateTime = z.string().datetime({ offset: true }).optional()
const boolText = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional()

function csvOf<TValue extends string>(allowed: readonly TValue[]) {
  return z
    .string()
    .trim()
    .min(1)
    .max(200)
    .transform((raw) => raw.split(',').map((value) => value.trim()))
    .refine((list): list is TValue[] => list.every((value) => (allowed as readonly string[]).includes(value)))
    .optional()
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export const lossReportQuerySchema = z
  .object({
    ...pageShape,
    /** Ausente: 30 dias antes de `to`. */
    from: optionalDateTime,
    /** Ausente: agora. Exclusivo. */
    to: optionalDateTime,
    category: csvOf<LossCategory>(LOSS_CATEGORIES),
    ingredientId: z.string().uuid().optional(),
    bucket: z.enum(REPORT_BUCKETS as [ReportBucket, ...ReportBucket[]]).default(REPORT_BUCKET.DAY),
    /** Fuso dos dias da série (IANA). Ausente: o `reportTimeZone` do módulo, ou UTC. */
    timeZone: z.string().trim().min(1).max(64).refine(isTimeZone).optional(),
    sort: z.enum(LOSS_REPORT_SORTS as [LossReportSort, ...LossReportSort[]]).default(LOSS_REPORT_SORT.VALUE),
    order: z.enum([SORT_ORDER.ASC, SORT_ORDER.DESC]).default(SORT_ORDER.DESC),
  })
  .refine((query) => !query.from || !query.to || new Date(query.from) < new Date(query.to), {
    message: '`from` precisa ser antes de `to`',
    path: ['from'],
  })
export type LossReportQuery = z.output<typeof lossReportQuerySchema>
export type LossReportQueryInput = z.input<typeof lossReportQuerySchema>

export const writeOffExpiredSchema = z.object({
  /** Ausente: todos os lotes vencidos com saldo da empresa. */
  batchId: z.string().uuid().optional(),
})
export type WriteOffExpiredData = z.output<typeof writeOffExpiredSchema>

/** Vazio vira `null`; ausente vira `null` (criar) ou fica ausente (alterar só o enviado). */
function emptyToNull<TSchema extends z.ZodTypeAny>(schema: TSchema) {
  return {
    create: schema
      .nullable()
      .optional()
      .transform((value: string | null | undefined) => (value ? value : null)),
    update: schema
      .nullable()
      .optional()
      .transform((value: string | null | undefined) => (value === undefined ? undefined : value ? value : null)),
  }
}

const nullableText = (max: number) => emptyToNull(z.string().trim().max(max))

const documentField = emptyToNull(
  z
    .string()
    .trim()
    .max(STOCK_LIMITS.SUPPLIER_DOCUMENT + 10)
    .transform((value) => value.replace(/[^0-9A-Za-z]/g, '').toUpperCase())
    .refine((value) => value === '' || (value.length >= 11 && value.length <= STOCK_LIMITS.SUPPLIER_DOCUMENT), {
      message: 'Documento com 11 a 20 caracteres (CPF, CNPJ ou equivalente).',
    }),
)

const phoneField = emptyToNull(
  z
    .string()
    .trim()
    .max(STOCK_LIMITS.SUPPLIER_PHONE)
    .refine((value) => value === '' || /^\+?[0-9 ()-]{8,}$/.test(value), { message: 'Telefone inválido.' }),
)

const emailField = emptyToNull(
  z.union([z.literal(''), z.string().trim().toLowerCase().email().max(STOCK_LIMITS.SUPPLIER_EMAIL)]),
)

const contactField = nullableText(STOCK_LIMITS.SUPPLIER_CONTACT)
const supplierName = z.string().trim().min(1).max(STOCK_LIMITS.SUPPLIER_NAME)

export const createSupplierSchema = z.object({
  name: supplierName,
  document: documentField.create,
  contactName: contactField.create,
  email: emailField.create,
  phone: phoneField.create,
  notes: z.string().trim().max(STOCK_LIMITS.NOTE).default(''),
  isActive: z.boolean().default(true),
})
export type CreateSupplierInput = z.input<typeof createSupplierSchema>
export type CreateSupplierData = z.output<typeof createSupplierSchema>

/** Só os campos enviados mudam. */
export const updateSupplierSchema = z
  .object({
    name: supplierName.optional(),
    document: documentField.update,
    contactName: contactField.update,
    email: emailField.update,
    phone: phoneField.update,
    notes: z.string().trim().max(STOCK_LIMITS.NOTE).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), { message: 'Nada para alterar.' })
export type UpdateSupplierInput = z.input<typeof updateSupplierSchema>
export type UpdateSupplierData = z.output<typeof updateSupplierSchema>

export const listSuppliersQuerySchema = z.object({
  ...pageShape,
  search: z.string().trim().max(STOCK_LIMITS.SEARCH).optional(),
  isActive: boolText,
  sort: z.enum(SUPPLIER_SORTS as [SupplierSort, ...SupplierSort[]]).default(SUPPLIER_SORT.NAME),
  order: z.enum([SORT_ORDER.ASC, SORT_ORDER.DESC]).default(SORT_ORDER.ASC),
})
export type ListSuppliersQuery = z.output<typeof listSuppliersQuerySchema>

export const ingredientSupplierSchema = z.object({
  supplierSku: nullableText(STOCK_LIMITS.SUPPLIER_SKU).create,
  packSize: positiveDecimalSchema.nullable().optional(),
  packUnit: unitSchema.nullable().optional(),
  lastPrice: decimalSchema.nullable().optional(),
  priority: z.number().int().min(0).max(STOCK_LIMITS.PRIORITY).default(0),
})
export type IngredientSupplierInput = z.input<typeof ingredientSupplierSchema>
export type IngredientSupplierData = z.output<typeof ingredientSupplierSchema>

export const lastPurchasesQuerySchema = z.object({
  ...pageShape,
  ingredientId: z.string().uuid().optional(),
  supplierId: z.string().uuid().optional(),
})
export type LastPurchasesQuery = z.output<typeof lastPurchasesQuerySchema>
