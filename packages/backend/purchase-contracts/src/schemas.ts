/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { decimalSchema, positiveDecimalSchema, RECIPE_UNITS, type RecipeUnit } from '@adatechnology/recipe-contracts'
import { z } from 'zod'

import {
  DISPATCH_CHANNEL,
  DISPATCH_CHANNELS,
  ORDER_STATUSES,
  SORT_ORDER,
  type DispatchChannel,
  type OrderStatus,
} from './purchase.types'
import { isCivilDate } from './rules/schedule'

export const PURCHASE_LIMITS = {
  NAME: 160,
  DOCUMENT: 20,
  CONTACT: 120,
  EMAIL: 254,
  PHONE: 30,
  SKU: 100,
  UNIT: 12,
  ITEM_REF: 128,
  NOTE: 2000,
  REASON: 500,
  BATCH_CODE: 100,
  INVOICE_NUMBER: 30,
  SEARCH: 100,
  PAGE_SIZE: 100,
  ORDER_LINES: 300,
  TERMS: 24,
  TERM_DAYS: 365,
  LEAD_DAYS: 365,
  PRIORITY: 1000,
  LOOKUP: 500,
  IDEMPOTENCY_KEY: 128,
  XML_BYTES: 5_000_000,
  REPORT_DAYS: 400,
} as const

const unitSchema = z.enum(RECIPE_UNITS as [RecipeUnit, ...RecipeUnit[]])
/** Dinheiro: até 2 casas. */
export const moneySchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Valor com até duas casas.')
const civilDate = z.string().refine(isCivilDate, 'Data no formato aaaa-mm-dd.')
const pageShape = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(PURCHASE_LIMITS.PAGE_SIZE).default(20),
}
const boolText = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional()

function csvOf<TValue extends string>(allowed: readonly TValue[]) {
  return z
    .string()
    .trim()
    .transform((value) =>
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    )
    .refine((values) => values.every((value) => (allowed as readonly string[]).includes(value)), 'Valor inválido.')
    .transform((values) => values as TValue[])
    .optional()
}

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
    .max(PURCHASE_LIMITS.DOCUMENT + 10)
    .transform((value) => value.replace(/[^0-9A-Za-z]/g, '').toUpperCase())
    .refine((value) => value === '' || (value.length >= 11 && value.length <= PURCHASE_LIMITS.DOCUMENT), {
      message: 'Documento com 11 a 20 caracteres (CPF, CNPJ ou equivalente).',
    }),
)

const phoneField = emptyToNull(
  z
    .string()
    .trim()
    .max(PURCHASE_LIMITS.PHONE)
    .refine((value) => value === '' || /^\+?[0-9 ()-]{8,}$/.test(value), { message: 'Telefone inválido.' }),
)

const emailField = emptyToNull(
  z.union([z.literal(''), z.string().trim().toLowerCase().email().max(PURCHASE_LIMITS.EMAIL)]),
)

const termDaysSchema = z
  .array(z.number().int().min(0).max(PURCHASE_LIMITS.TERM_DAYS))
  .max(PURCHASE_LIMITS.TERMS)
  .transform((days) => [...new Set(days)].sort((a, b) => a - b))
const weekdaysSchema = z
  .array(z.number().int().min(0).max(6))
  .max(7)
  .transform((days) => [...new Set(days)].sort((a, b) => a - b))

const supplierShape = {
  name: z.string().trim().min(1).max(PURCHASE_LIMITS.NAME),
  document: documentField.create,
  contactName: nullableText(PURCHASE_LIMITS.CONTACT).create,
  email: emailField.create,
  phone: phoneField.create,
  whatsapp: phoneField.create,
  paymentTermDays: termDaysSchema.default([0]),
  leadTimeDays: z.number().int().min(0).max(PURCHASE_LIMITS.LEAD_DAYS).nullable().default(null),
  minimumOrderAmount: moneySchema.nullable().default(null),
  deliveryWeekdays: weekdaysSchema.default([]),
  notes: z.string().trim().max(PURCHASE_LIMITS.NOTE).default(''),
  isActive: z.boolean().default(true),
}

/** `id` opcional: o host que já tem fornecedores (no estoque, por exemplo) importa mantendo o mesmo id. */
export const createSupplierSchema = z.object({ id: z.string().uuid().optional(), ...supplierShape })
export type CreateSupplierInput = z.input<typeof createSupplierSchema>
export type CreateSupplierData = z.output<typeof createSupplierSchema>

export const updateSupplierSchema = z
  .object({
    name: supplierShape.name.optional(),
    document: documentField.update,
    contactName: nullableText(PURCHASE_LIMITS.CONTACT).update,
    email: emailField.update,
    phone: phoneField.update,
    whatsapp: phoneField.update,
    paymentTermDays: termDaysSchema.optional(),
    leadTimeDays: z.number().int().min(0).max(PURCHASE_LIMITS.LEAD_DAYS).nullable().optional(),
    minimumOrderAmount: moneySchema.nullable().optional(),
    deliveryWeekdays: weekdaysSchema.optional(),
    notes: z.string().trim().max(PURCHASE_LIMITS.NOTE).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), { message: 'Nada para alterar.' })
export type UpdateSupplierInput = z.input<typeof updateSupplierSchema>
export type UpdateSupplierData = z.output<typeof updateSupplierSchema>

export const SUPPLIER_SORTS = ['name', 'createdAt', 'updatedAt'] as const
export type SupplierSort = (typeof SUPPLIER_SORTS)[number]

export const listSuppliersQuerySchema = z.object({
  ...pageShape,
  search: z.string().trim().max(PURCHASE_LIMITS.SEARCH).optional(),
  isActive: boolText,
  sort: z.enum(SUPPLIER_SORTS).default('name'),
  order: z.enum([SORT_ORDER.ASC, SORT_ORDER.DESC]).default(SORT_ORDER.ASC),
})
export type ListSuppliersQuery = z.output<typeof listSuppliersQuerySchema>

export const supplierLookupSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(PURCHASE_LIMITS.LOOKUP),
})
export type SupplierLookupData = z.output<typeof supplierLookupSchema>

const supplierItemShape = {
  itemRef: z.string().trim().min(1).max(PURCHASE_LIMITS.ITEM_REF).nullable().default(null),
  itemName: z.string().trim().min(1).max(PURCHASE_LIMITS.NAME),
  supplierSku: nullableText(PURCHASE_LIMITS.SKU).create,
  purchaseUnit: z.string().trim().min(1).max(PURCHASE_LIMITS.UNIT),
  unitsPerPurchase: positiveDecimalSchema.default('1'),
  stockUnit: unitSchema.nullable().default(null),
  lastPrice: decimalSchema.nullable().default(null),
  priority: z.number().int().min(0).max(PURCHASE_LIMITS.PRIORITY).default(0),
  isActive: z.boolean().default(true),
}

export const createSupplierItemSchema = z.object(supplierItemShape)
export type CreateSupplierItemInput = z.input<typeof createSupplierItemSchema>
export type CreateSupplierItemData = z.output<typeof createSupplierItemSchema>

export const updateSupplierItemSchema = z
  .object({
    itemRef: supplierItemShape.itemRef.optional(),
    itemName: supplierItemShape.itemName.optional(),
    supplierSku: nullableText(PURCHASE_LIMITS.SKU).update,
    purchaseUnit: supplierItemShape.purchaseUnit.optional(),
    unitsPerPurchase: positiveDecimalSchema.optional(),
    stockUnit: unitSchema.nullable().optional(),
    lastPrice: decimalSchema.nullable().optional(),
    priority: z.number().int().min(0).max(PURCHASE_LIMITS.PRIORITY).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), { message: 'Nada para alterar.' })
export type UpdateSupplierItemData = z.output<typeof updateSupplierItemSchema>

export const listSupplierItemsQuerySchema = z.object({
  ...pageShape,
  supplierId: z.string().uuid().optional(),
  itemRef: z.string().trim().max(PURCHASE_LIMITS.ITEM_REF).optional(),
  search: z.string().trim().max(PURCHASE_LIMITS.SEARCH).optional(),
  isActive: boolText,
})
export type ListSupplierItemsQuery = z.output<typeof listSupplierItemsQuerySchema>

/**
 * Linha de pedido. Com `supplierItemId`, item, código, unidade e conversão vêm do cadastro (e o preço, do último
 * preço se não vier). Sem ele, a linha é livre: `itemName` e `purchaseUnit` são obrigatórios.
 */
export const orderLineInputSchema = z
  .object({
    supplierItemId: z.string().uuid().optional(),
    itemRef: z.string().trim().min(1).max(PURCHASE_LIMITS.ITEM_REF).optional(),
    itemName: z.string().trim().min(1).max(PURCHASE_LIMITS.NAME).optional(),
    supplierSku: z.string().trim().max(PURCHASE_LIMITS.SKU).optional(),
    purchaseUnit: z.string().trim().min(1).max(PURCHASE_LIMITS.UNIT).optional(),
    unitsPerPurchase: positiveDecimalSchema.optional(),
    stockUnit: unitSchema.optional(),
    quantity: positiveDecimalSchema,
    unitPrice: decimalSchema.optional(),
    notes: z.string().trim().max(PURCHASE_LIMITS.REASON).optional(),
  })
  .refine(
    (line) => line.supplierItemId !== undefined || (line.itemName !== undefined && line.purchaseUnit !== undefined),
    {
      message: 'Linha sem item do fornecedor precisa de nome e unidade de compra.',
    },
  )
export type OrderLineInput = z.input<typeof orderLineInputSchema>
export type OrderLineData = z.output<typeof orderLineInputSchema>

export const createOrderSchema = z.object({
  supplierId: z.string().uuid(),
  expectedAt: civilDate.nullable().optional(),
  notes: z.string().trim().max(PURCHASE_LIMITS.NOTE).default(''),
  freight: moneySchema.default('0'),
  discount: moneySchema.default('0'),
  /** Ausente: a condição do fornecedor. */
  paymentTermDays: termDaysSchema.optional(),
  lines: z.array(orderLineInputSchema).min(1).max(PURCHASE_LIMITS.ORDER_LINES),
})
export type CreateOrderInput = z.input<typeof createOrderSchema>
export type CreateOrderData = z.output<typeof createOrderSchema>

/** Só no rascunho. `lines` presente substitui todas as linhas. */
export const updateOrderSchema = z
  .object({
    expectedAt: civilDate.nullable().optional(),
    notes: z.string().trim().max(PURCHASE_LIMITS.NOTE).optional(),
    freight: moneySchema.optional(),
    discount: moneySchema.optional(),
    paymentTermDays: termDaysSchema.optional(),
    lines: z.array(orderLineInputSchema).min(1).max(PURCHASE_LIMITS.ORDER_LINES).optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), { message: 'Nada para alterar.' })
export type UpdateOrderData = z.output<typeof updateOrderSchema>

export const reasonSchema = z.object({ reason: z.string().trim().min(1).max(PURCHASE_LIMITS.REASON) })
export type ReasonData = z.output<typeof reasonSchema>

export const optionalReasonSchema = z.object({ reason: z.string().trim().max(PURCHASE_LIMITS.REASON).default('') })
export type OptionalReasonData = z.output<typeof optionalReasonSchema>

export const sendOrderSchema = z.object({
  channel: z.enum(DISPATCH_CHANNELS as [DispatchChannel, ...DispatchChannel[]]).default(DISPATCH_CHANNEL.WHATSAPP),
  /** Preço no texto do pedido (padrão: sem). */
  withPrices: z.boolean().default(false),
})
export type SendOrderData = z.output<typeof sendOrderSchema>

export const ORDER_SORTS = ['number', 'createdAt', 'expectedAt', 'total'] as const
export type OrderSort = (typeof ORDER_SORTS)[number]

export const listOrdersQuerySchema = z.object({
  ...pageShape,
  status: csvOf(ORDER_STATUSES as readonly OrderStatus[]),
  supplierId: z.string().uuid().optional(),
  /** Número do pedido ou nome do fornecedor. */
  search: z.string().trim().max(PURCHASE_LIMITS.SEARCH).optional(),
  late: boolText,
  from: civilDate.optional(),
  to: civilDate.optional(),
  sort: z.enum(ORDER_SORTS).default('number'),
  order: z.enum([SORT_ORDER.ASC, SORT_ORDER.DESC]).default(SORT_ORDER.DESC),
})
export type ListOrdersQuery = z.output<typeof listOrdersQuerySchema>

export const receiptLineInputSchema = z
  .object({
    /** Linha do pedido que está chegando (recebimento com pedido). */
    orderLineId: z.string().uuid().optional(),
    supplierItemId: z.string().uuid().optional(),
    itemRef: z.string().trim().min(1).max(PURCHASE_LIMITS.ITEM_REF).optional(),
    itemName: z.string().trim().min(1).max(PURCHASE_LIMITS.NAME).optional(),
    supplierSku: z.string().trim().max(PURCHASE_LIMITS.SKU).optional(),
    purchaseUnit: z.string().trim().min(1).max(PURCHASE_LIMITS.UNIT).optional(),
    unitsPerPurchase: positiveDecimalSchema.optional(),
    stockUnit: unitSchema.optional(),
    /** Na unidade de compra. */
    quantity: positiveDecimalSchema,
    /** Ausente: o preço do pedido (ou o último do fornecedor). */
    unitPrice: decimalSchema.optional(),
    batchCode: z.string().trim().max(PURCHASE_LIMITS.BATCH_CODE).optional(),
    expiresAt: civilDate.nullable().optional(),
    divergenceReason: z.string().trim().max(PURCHASE_LIMITS.REASON).optional(),
  })
  .refine(
    (line) =>
      line.orderLineId !== undefined ||
      line.supplierItemId !== undefined ||
      (line.itemName !== undefined && line.purchaseUnit !== undefined),
    { message: 'Linha precisa da linha do pedido, do item do fornecedor ou de nome e unidade.' },
  )
export type ReceiptLineInput = z.input<typeof receiptLineInputSchema>
export type ReceiptLineData = z.output<typeof receiptLineInputSchema>

const installmentInput = z.object({ dueDate: civilDate, amount: moneySchema })

export const receiveSchema = z.object({
  /** Obrigatório no recebimento sem pedido; com pedido, vem dele. */
  supplierId: z.string().uuid().optional(),
  /** ISO com fuso. Ausente: agora. */
  receivedAt: z.string().datetime({ offset: true }).optional(),
  invoiceNumber: z.string().trim().max(PURCHASE_LIMITS.INVOICE_NUMBER).optional(),
  invoiceKey: z
    .string()
    .trim()
    .transform((value) => value.replace(/\D/g, ''))
    .refine((value) => value === '' || value.length === 44, 'Chave de acesso com 44 dígitos.')
    .optional(),
  invoiceIssuedAt: z.string().datetime({ offset: true }).optional(),
  freight: moneySchema.default('0'),
  discount: moneySchema.default('0'),
  notes: z.string().trim().max(PURCHASE_LIMITS.NOTE).default(''),
  /** Mesmo valor reenviado devolve o recebimento já gravado (clique duplo, rede caindo). */
  idempotencyKey: z.string().trim().min(1).max(PURCHASE_LIMITS.IDEMPOTENCY_KEY).optional(),
  /** Parcelas da conta a pagar; ausente: pela condição do pedido/fornecedor, ou pelas duplicatas da nota. */
  installments: z.array(installmentInput).min(1).max(PURCHASE_LIMITS.TERMS).optional(),
  lines: z.array(receiptLineInputSchema).min(1).max(PURCHASE_LIMITS.ORDER_LINES),
})
export type ReceiveInput = z.input<typeof receiveSchema>
export type ReceiveData = z.output<typeof receiveSchema>

export const listReceiptsQuerySchema = z.object({
  ...pageShape,
  supplierId: z.string().uuid().optional(),
  orderId: z.string().uuid().optional(),
  from: civilDate.optional(),
  to: civilDate.optional(),
  /** Só os que tiveram falha numa integração (estoque ou contas), para reprocessar. */
  failed: boolText,
})
export type ListReceiptsQuery = z.output<typeof listReceiptsQuerySchema>

export const priceHistoryQuerySchema = z
  .object({
    ...pageShape,
    itemRef: z.string().trim().max(PURCHASE_LIMITS.ITEM_REF).optional(),
    supplierItemId: z.string().uuid().optional(),
    supplierId: z.string().uuid().optional(),
    from: civilDate.optional(),
    to: civilDate.optional(),
  })
  .refine((query) => query.itemRef !== undefined || query.supplierItemId !== undefined, {
    message: 'Informe itemRef ou supplierItemId.',
  })
export type PriceHistoryQuery = z.output<typeof priceHistoryQuerySchema>

export const itemRefsLookupSchema = z.object({
  itemRefs: z.array(z.string().trim().min(1).max(PURCHASE_LIMITS.ITEM_REF)).min(1).max(PURCHASE_LIMITS.LOOKUP),
})
export type ItemRefsLookupData = z.output<typeof itemRefsLookupSchema>

export const suggestionQuerySchema = z.object({ supplierId: z.string().uuid().optional() })
export type SuggestionQuery = z.output<typeof suggestionQuerySchema>

export const ordersFromSuggestionSchema = z.object({
  /** Ausente: um rascunho por fornecedor sugerido. */
  supplierIds: z.array(z.string().uuid()).max(100).optional(),
  expectedAt: civilDate.nullable().optional(),
})
export type OrdersFromSuggestionData = z.output<typeof ordersFromSuggestionSchema>

export const nfePreviewSchema = z.object({
  xml: z.string().min(1).max(PURCHASE_LIMITS.XML_BYTES),
  /** Casa os itens da nota com as linhas pendentes deste pedido. */
  orderId: z.string().uuid().optional(),
})
export type NfePreviewData = z.output<typeof nfePreviewSchema>

export const REPORT_GROUP = { SUPPLIER: 'supplier', ITEM: 'item', MONTH: 'month' } as const
export type ReportGroup = (typeof REPORT_GROUP)[keyof typeof REPORT_GROUP]
export const REPORT_GROUPS = Object.values(REPORT_GROUP) as readonly ReportGroup[]

export const spendReportQuerySchema = z
  .object({
    from: civilDate,
    to: civilDate,
    groupBy: z.enum(REPORT_GROUPS as [ReportGroup, ...ReportGroup[]]).default(REPORT_GROUP.SUPPLIER),
    supplierId: z.string().uuid().optional(),
    itemRef: z.string().trim().max(PURCHASE_LIMITS.ITEM_REF).optional(),
  })
  .refine((query) => query.from <= query.to, { message: 'Início depois do fim.' })
export type SpendReportQuery = z.output<typeof spendReportQuerySchema>

export const supplierPerformanceQuerySchema = z
  .object({ from: civilDate, to: civilDate })
  .refine((query) => query.from <= query.to, { message: 'Início depois do fim.' })
export type SupplierPerformanceQuery = z.output<typeof supplierPerformanceQuerySchema>

export const exportFormatSchema = z.object({ format: z.enum(['csv', 'xlsx']).default('csv') })
export type ExportFormatQuery = z.output<typeof exportFormatSchema>
