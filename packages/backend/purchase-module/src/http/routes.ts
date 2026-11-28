/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Rotas do painel (`admin`: leitura, escrita e aprovação) e de serviço (leituras em lote e pagamento vindo do
 * financeiro). `companyId` sai sempre do token, nunca do corpo.
 */

import {
  createOrderSchema,
  createSupplierItemSchema,
  createSupplierSchema,
  DEFAULT_PURCHASE_SCOPES,
  exportFormatSchema,
  itemRefsLookupSchema,
  listOrdersQuerySchema,
  listReceiptsQuerySchema,
  listSupplierItemsQuerySchema,
  listSuppliersQuerySchema,
  nfePreviewSchema,
  optionalReasonSchema,
  OrderNotFoundError,
  ordersFromSuggestionSchema,
  PurchaseUnauthenticatedError,
  priceHistoryQuerySchema,
  reasonSchema,
  ReceiptNotFoundError,
  receiveSchema,
  sendOrderSchema,
  spendReportQuerySchema,
  suggestionQuerySchema,
  SupplierItemNotFoundError,
  supplierLookupSchema,
  SupplierNotFoundError,
  supplierPerformanceQuerySchema,
  updateOrderSchema,
  updateSupplierItemSchema,
  updateSupplierSchema,
  type CreateOrderData,
  type CreateSupplierData,
  type CreateSupplierItemData,
  type ExportFormatQuery,
  type ItemRefsLookupData,
  type ListOrdersQuery,
  type ListReceiptsQuery,
  type ListSupplierItemsQuery,
  type ListSuppliersQuery,
  type NfePreviewData,
  type OptionalReasonData,
  type OrdersFromSuggestionData,
  type PriceHistoryQuery,
  type ReasonData,
  type ReceiveData,
  type SendOrderData,
  type SpendReportQuery,
  type SuggestionQuery,
  type SupplierLookupData,
  type SupplierPerformanceQuery,
  type UpdateOrderData,
  type UpdateSupplierData,
  type UpdateSupplierItemData,
} from '@adatechnology/purchase-contracts'
import type { HttpResult, ModuleRoute, ModuleRouteTable, RequestContext } from '@adatechnology/module-http'
import { z } from 'zod'

import type { PurchaseModule } from '../PurchaseModule'

export type CreatePurchaseRoutesParams = { readonly module: PurchaseModule }

type RouteAccess = Pick<ModuleRoute, 'scope' | 'requiredScopes'>

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function companyOf(context: RequestContext): string {
  if (!context.auth?.companyId) throw new PurchaseUnauthenticatedError()
  return context.auth.companyId
}

function actorOf(context: RequestContext): { companyId: string; actorId?: string } {
  const companyId = companyOf(context)
  return { companyId, ...(context.auth?.userId ? { actorId: context.auth.userId } : {}) }
}

/** Id de caminho inválido responde o mesmo 404 de "não existe". */
function uuidParam(context: RequestContext, name: string, notFound: (value: string) => Error): string {
  const value = context.params[name] ?? ''
  if (!UUID_PATTERN.test(value)) throw notFound(value)
  return value
}

const json = (status: number, data: unknown): HttpResult => ({ kind: 'json', status, body: { data } })
const empty = (): HttpResult => ({ kind: 'empty', status: 204 })
const supplierId = (context: RequestContext) => uuidParam(context, 'id', (value) => new SupplierNotFoundError(value))
const supplierItemId = (context: RequestContext) =>
  uuidParam(context, 'id', (value) => new SupplierItemNotFoundError(value))
const orderId = (context: RequestContext) => uuidParam(context, 'id', (value) => new OrderNotFoundError(value))
const receiptId = (context: RequestContext) => uuidParam(context, 'id', (value) => new ReceiptNotFoundError(value))

const messageQuerySchema = z.object({
  withPrices: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
})

const exportSpendQuerySchema = z.intersection(spendReportQuerySchema, exportFormatSchema)

const paymentSchema = z
  .object({
    receiptId: z.string().uuid().optional(),
    payableRef: z.string().trim().min(1).max(200).optional(),
    installmentNumber: z.number().int().min(1).max(100),
    /** `null` desfaz o pagamento (reaberto no financeiro). */
    paidAmount: z
      .string()
      .regex(/^\d{1,12}(\.\d{1,2})?$/)
      .nullable(),
    paidAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
  })
  .refine((value) => value.receiptId !== undefined || value.payableRef !== undefined, {
    message: 'Informe receiptId ou payableRef.',
  })

function supplierRoutes(module: PurchaseModule, read: RouteAccess, write: RouteAccess): ModuleRoute[] {
  const { suppliers } = module.useCases
  return [
    {
      ...read,
      method: 'GET',
      path: '/suppliers',
      querySchema: listSuppliersQuerySchema,
      operationId: 'purchaseListSuppliers',
      summary: 'Fornecedores (busca, ativos, ordenação, paginação)',
      handler: async (context) =>
        json(
          200,
          await suppliers.list({
            companyId: companyOf(context),
            query: context.query as unknown as ListSuppliersQuery,
          }),
        ),
    },
    {
      ...write,
      method: 'POST',
      path: '/suppliers',
      bodySchema: createSupplierSchema,
      operationId: 'purchaseCreateSupplier',
      summary: 'Cadastra fornecedor (condição de pagamento, prazo, pedido mínimo, dias de entrega)',
      handler: async (context) =>
        json(201, await suppliers.create({ companyId: companyOf(context), input: context.body as CreateSupplierData })),
    },
    {
      ...read,
      method: 'GET',
      path: '/suppliers/:id',
      operationId: 'purchaseGetSupplier',
      summary: 'Fornecedor',
      handler: async (context) =>
        json(200, await suppliers.get({ companyId: companyOf(context), id: supplierId(context) })),
    },
    {
      ...write,
      method: 'PATCH',
      path: '/suppliers/:id',
      bodySchema: updateSupplierSchema,
      operationId: 'purchaseUpdateSupplier',
      summary: 'Altera fornecedor (só os campos enviados; `isActive: false` desativa)',
      handler: async (context) =>
        json(
          200,
          await suppliers.update({
            companyId: companyOf(context),
            id: supplierId(context),
            input: context.body as UpdateSupplierData,
          }),
        ),
    },
    {
      ...write,
      method: 'DELETE',
      path: '/suppliers/:id',
      operationId: 'purchaseDeleteSupplier',
      summary: 'Exclui fornecedor sem pedido nem recebimento (com histórico: 409, desative)',
      handler: async (context) => {
        await suppliers.remove({ companyId: companyOf(context), id: supplierId(context) })
        return empty()
      },
    },
    {
      ...write,
      method: 'POST',
      path: '/suppliers/:id/items',
      bodySchema: createSupplierItemSchema,
      operationId: 'purchaseCreateSupplierItem',
      summary: 'Item que o fornecedor vende: código, embalagem, conversão para o estoque, preço',
      handler: async (context) =>
        json(
          201,
          await suppliers.createItem({
            companyId: companyOf(context),
            supplierId: supplierId(context),
            input: context.body as CreateSupplierItemData,
          }),
        ),
    },
    {
      ...read,
      method: 'GET',
      path: '/supplier-items',
      querySchema: listSupplierItemsQuerySchema,
      operationId: 'purchaseListSupplierItems',
      summary: 'Itens de fornecedor (por fornecedor, por item do catálogo, busca)',
      handler: async (context) =>
        json(
          200,
          await suppliers.listItems({
            companyId: companyOf(context),
            query: context.query as unknown as ListSupplierItemsQuery,
          }),
        ),
    },
    {
      ...read,
      method: 'GET',
      path: '/supplier-items/:id',
      operationId: 'purchaseGetSupplierItem',
      summary: 'Item de fornecedor',
      handler: async (context) =>
        json(200, await suppliers.getItem({ companyId: companyOf(context), id: supplierItemId(context) })),
    },
    {
      ...write,
      method: 'PATCH',
      path: '/supplier-items/:id',
      bodySchema: updateSupplierItemSchema,
      operationId: 'purchaseUpdateSupplierItem',
      summary: 'Altera item de fornecedor',
      handler: async (context) =>
        json(
          200,
          await suppliers.updateItem({
            companyId: companyOf(context),
            id: supplierItemId(context),
            input: context.body as UpdateSupplierItemData,
          }),
        ),
    },
    {
      ...write,
      method: 'DELETE',
      path: '/supplier-items/:id',
      operationId: 'purchaseDeleteSupplierItem',
      summary: 'Remove item de fornecedor (pedidos antigos guardam a cópia)',
      handler: async (context) => {
        await suppliers.removeItem({ companyId: companyOf(context), id: supplierItemId(context) })
        return empty()
      },
    },
  ]
}

function orderRoutes(
  module: PurchaseModule,
  read: RouteAccess,
  write: RouteAccess,
  approve: RouteAccess,
): ModuleRoute[] {
  const { orders } = module.useCases
  const action = (
    path: string,
    operationId: string,
    summary: string,
    run: (context: RequestContext) => Promise<unknown>,
    access: RouteAccess = write,
    bodySchema?: z.ZodTypeAny,
  ): ModuleRoute => ({
    ...access,
    method: 'POST',
    path,
    ...(bodySchema ? { bodySchema } : {}),
    operationId,
    summary,
    handler: async (context) => json(200, await run(context)),
  })
  return [
    {
      ...read,
      method: 'GET',
      path: '/orders',
      querySchema: listOrdersQuerySchema,
      operationId: 'purchaseListOrders',
      summary: 'Pedidos de compra (status, fornecedor, atrasados, período, número)',
      handler: async (context) =>
        json(
          200,
          await orders.list({ companyId: companyOf(context), query: context.query as unknown as ListOrdersQuery }),
        ),
    },
    {
      ...write,
      method: 'POST',
      path: '/orders',
      bodySchema: createOrderSchema,
      operationId: 'purchaseCreateOrder',
      summary: 'Cria rascunho (número sequencial por empresa; previsão padrão pelo prazo do fornecedor)',
      handler: async (context) =>
        json(201, await orders.create({ ...actorOf(context), input: context.body as CreateOrderData })),
    },
    {
      ...read,
      method: 'GET',
      path: '/orders/:id',
      operationId: 'purchaseGetOrder',
      summary: 'Pedido com linhas, recebido e pendente por linha',
      handler: async (context) => json(200, await orders.get({ companyId: companyOf(context), id: orderId(context) })),
    },
    {
      ...write,
      method: 'PATCH',
      path: '/orders/:id',
      bodySchema: updateOrderSchema,
      operationId: 'purchaseUpdateOrder',
      summary: 'Altera rascunho (`lines` substitui todas)',
      handler: async (context) =>
        json(
          200,
          await orders.update({ ...actorOf(context), id: orderId(context), input: context.body as UpdateOrderData }),
        ),
    },
    {
      ...read,
      method: 'GET',
      path: '/orders/:id/message',
      querySchema: messageQuerySchema,
      operationId: 'purchaseOrderMessage',
      summary: 'Texto do pedido para o fornecedor (o mesmo do WhatsApp)',
      handler: async (context) =>
        json(
          200,
          await orders.message({
            companyId: companyOf(context),
            id: orderId(context),
            withPrices: (context.query as { withPrices?: boolean }).withPrices === true,
          }),
        ),
    },
    action(
      '/orders/:id/submit',
      'purchaseSubmitOrder',
      'Envia para aprovação (ou aprova direto abaixo do limite)',
      (context) => orders.submit({ ...actorOf(context), id: orderId(context) }),
    ),
    action(
      '/orders/:id/approve',
      'purchaseApproveOrder',
      'Aprova (escopo de aprovação; quem submeteu não aprova)',
      (context) => orders.approve({ ...actorOf(context), id: orderId(context) }),
      approve,
    ),
    action(
      '/orders/:id/reject',
      'purchaseRejectOrder',
      'Recusa com motivo (volta a rascunho)',
      (context) =>
        orders.reject({ ...actorOf(context), id: orderId(context), reason: (context.body as ReasonData).reason }),
      approve,
      reasonSchema,
    ),
    action(
      '/orders/:id/send',
      'purchaseSendOrder',
      'Envia ao fornecedor (WhatsApp/e-mail pela porta, ou `manual`)',
      (context) => orders.send({ ...actorOf(context), id: orderId(context), input: context.body as SendOrderData }),
      write,
      sendOrderSchema,
    ),
    action(
      '/orders/:id/cancel',
      'purchaseCancelOrder',
      'Cancela (até o primeiro recebimento)',
      (context) =>
        orders.cancel({ ...actorOf(context), id: orderId(context), reason: (context.body as ReasonData).reason }),
      write,
      reasonSchema,
    ),
    action(
      '/orders/:id/close',
      'purchaseCloseOrder',
      'Encerra o saldo de um pedido recebido em parte',
      (context) =>
        orders.close({
          ...actorOf(context),
          id: orderId(context),
          reason: (context.body as OptionalReasonData).reason,
        }),
      write,
      optionalReasonSchema,
    ),
    {
      ...write,
      method: 'POST',
      path: '/orders/:id/duplicate',
      operationId: 'purchaseDuplicateOrder',
      summary: 'Novo rascunho com as mesmas linhas e o último preço',
      handler: async (context) => json(201, await orders.duplicate({ ...actorOf(context), id: orderId(context) })),
    },
  ]
}

function receiptRoutes(module: PurchaseModule, read: RouteAccess, write: RouteAccess): ModuleRoute[] {
  const { receipts, nfe } = module.useCases
  return [
    {
      ...write,
      method: 'POST',
      path: '/orders/:id/receipts',
      bodySchema: receiveSchema,
      operationId: 'purchaseReceiveOrder',
      summary: 'Recebe (parcial ou total) um pedido: lote, validade, divergência, custo com rateio',
      handler: async (context) =>
        json(
          201,
          await receipts.receive({
            ...actorOf(context),
            orderId: orderId(context),
            input: context.body as ReceiveData,
          }),
        ),
    },
    {
      ...write,
      method: 'POST',
      path: '/receipts',
      bodySchema: receiveSchema,
      operationId: 'purchaseReceiveWithoutOrder',
      summary: 'Recebimento sem pedido (compra no balcão, feira)',
      handler: async (context) =>
        json(201, await receipts.receive({ ...actorOf(context), input: context.body as ReceiveData })),
    },
    {
      ...read,
      method: 'GET',
      path: '/receipts',
      querySchema: listReceiptsQuerySchema,
      operationId: 'purchaseListReceipts',
      summary: 'Recebimentos (fornecedor, pedido, período, com falha de integração)',
      handler: async (context) =>
        json(
          200,
          await receipts.list({ companyId: companyOf(context), query: context.query as unknown as ListReceiptsQuery }),
        ),
    },
    {
      ...read,
      method: 'GET',
      path: '/receipts/:id',
      operationId: 'purchaseGetReceipt',
      summary: 'Recebimento com linhas e situação das integrações',
      handler: async (context) =>
        json(200, await receipts.get({ companyId: companyOf(context), id: receiptId(context) })),
    },
    {
      ...write,
      method: 'POST',
      path: '/receipts/:id/retry',
      operationId: 'purchaseRetryReceipt',
      summary: 'Reenvia ao estoque e às contas o que falhou (idempotente)',
      handler: async (context) => json(200, await receipts.retry({ ...actorOf(context), id: receiptId(context) })),
    },
    {
      ...write,
      method: 'POST',
      path: '/nfe/preview',
      bodySchema: nfePreviewSchema,
      operationId: 'purchasePreviewNfe',
      summary: 'Lê o XML da NF-e e devolve a prévia do recebimento (não grava)',
      handler: async (context) => {
        const body = context.body as NfePreviewData
        return json(
          200,
          await nfe.preview({
            companyId: companyOf(context),
            xml: body.xml,
            ...(body.orderId ? { orderId: body.orderId } : {}),
          }),
        )
      },
    },
  ]
}

function insightRoutes(module: PurchaseModule, read: RouteAccess, write: RouteAccess): ModuleRoute[] {
  const { insights, reports } = module.useCases
  return [
    {
      ...read,
      method: 'GET',
      path: '/capabilities',
      operationId: 'purchaseCapabilities',
      summary: 'Portas ligadas e limite de aprovação (a tela esconde o que não se aplica)',
      handler: async (context) => {
        const companyId = companyOf(context)
        const threshold = (await module.config.approvalThresholdFor?.(companyId)) ?? null
        return json(200, { ...module.capabilities, approvalThreshold: threshold })
      },
    },
    {
      ...read,
      method: 'GET',
      path: '/suggestion',
      querySchema: suggestionQuerySchema,
      operationId: 'purchaseSuggestion',
      summary: 'Sugestão de pedido por fornecedor (necessidade, mínimo, saldo e a caminho)',
      handler: async (context) =>
        json(
          200,
          await insights.suggestion({ companyId: companyOf(context), query: context.query as SuggestionQuery }),
        ),
    },
    {
      ...write,
      method: 'POST',
      path: '/suggestion/orders',
      bodySchema: ordersFromSuggestionSchema,
      operationId: 'purchaseOrdersFromSuggestion',
      summary: 'Cria um rascunho por fornecedor a partir da sugestão',
      handler: async (context) =>
        json(
          201,
          await insights.ordersFromSuggestion({ ...actorOf(context), input: context.body as OrdersFromSuggestionData }),
        ),
    },
    {
      ...read,
      method: 'GET',
      path: '/prices/history',
      querySchema: priceHistoryQuerySchema,
      operationId: 'purchasePriceHistory',
      summary: 'Histórico de preço por item (todos os fornecedores ou um)',
      handler: async (context) =>
        json(
          200,
          await insights.priceHistory({
            companyId: companyOf(context),
            query: context.query as unknown as PriceHistoryQuery,
          }),
        ),
    },
    {
      ...read,
      method: 'POST',
      path: '/items/costs',
      bodySchema: itemRefsLookupSchema,
      operationId: 'purchaseItemCosts',
      summary: 'Último custo e custo médio por item',
      handler: async (context) =>
        json(
          200,
          await insights.itemCosts({
            companyId: companyOf(context),
            itemRefs: (context.body as ItemRefsLookupData).itemRefs,
          }),
        ),
    },
    {
      ...read,
      method: 'POST',
      path: '/items/incoming',
      bodySchema: itemRefsLookupSchema,
      operationId: 'purchaseIncomingSupply',
      summary: 'Quanto já foi pedido e ainda não chegou, por item',
      handler: async (context) =>
        json(
          200,
          await insights.incoming({
            companyId: companyOf(context),
            itemRefs: (context.body as ItemRefsLookupData).itemRefs,
          }),
        ),
    },
    {
      ...read,
      method: 'GET',
      path: '/reports/spend',
      querySchema: spendReportQuerySchema,
      operationId: 'purchaseSpendReport',
      summary: 'Gasto por fornecedor, item ou mês',
      handler: async (context) =>
        json(
          200,
          await reports.spend({ companyId: companyOf(context), query: context.query as unknown as SpendReportQuery }),
        ),
    },
    {
      ...read,
      method: 'GET',
      path: '/reports/spend/export',
      querySchema: exportSpendQuerySchema,
      operationId: 'purchaseExportSpendReport',
      summary: 'Gasto em CSV ou Excel',
      handler: async (context) => {
        const query = context.query as unknown as SpendReportQuery & ExportFormatQuery
        const file = await reports.exportSpend({ companyId: companyOf(context), query, format: query.format })
        return {
          kind: 'binary',
          status: 200,
          body: typeof file.body === 'string' ? new TextEncoder().encode(file.body) : file.body,
          contentType: file.contentType,
          headers: { 'Content-Disposition': `attachment; filename="${file.fileName}"`, 'Cache-Control': 'no-store' },
        }
      },
    },
    {
      ...read,
      method: 'GET',
      path: '/reports/suppliers',
      querySchema: supplierPerformanceQuerySchema,
      operationId: 'purchaseSupplierPerformance',
      summary: 'Desempenho do fornecedor: no prazo, atraso médio, divergência, total',
      handler: async (context) =>
        json(
          200,
          await reports.supplierPerformance({
            companyId: companyOf(context),
            query: context.query as unknown as SupplierPerformanceQuery,
          }),
        ),
    },
  ]
}

function serviceRoutes(module: PurchaseModule, service: RouteAccess): ModuleRoute[] {
  const { insights, suppliers, receipts } = module.useCases
  return [
    {
      ...service,
      method: 'POST',
      path: '/service/items/incoming',
      bodySchema: itemRefsLookupSchema,
      operationId: 'purchaseServiceIncoming',
      summary: 'A caminho por item (IncomingSupplyPort do estoque por HTTP)',
      handler: async (context) =>
        json(
          200,
          await insights.incoming({
            companyId: companyOf(context),
            itemRefs: (context.body as ItemRefsLookupData).itemRefs,
          }),
        ),
    },
    {
      ...service,
      method: 'POST',
      path: '/service/items/costs',
      bodySchema: itemRefsLookupSchema,
      operationId: 'purchaseServiceItemCosts',
      summary: 'Custo por item (para a ficha técnica)',
      handler: async (context) =>
        json(
          200,
          await insights.itemCosts({
            companyId: companyOf(context),
            itemRefs: (context.body as ItemRefsLookupData).itemRefs,
          }),
        ),
    },
    {
      ...service,
      method: 'POST',
      path: '/service/suppliers/lookup',
      bodySchema: supplierLookupSchema,
      operationId: 'purchaseServiceSupplierLookup',
      summary: 'Fornecedores por id (SupplierDirectoryPort do estoque por HTTP)',
      handler: async (context) =>
        json(
          200,
          await suppliers.findMany({ companyId: companyOf(context), ids: (context.body as SupplierLookupData).ids }),
        ),
    },
    {
      ...service,
      method: 'POST',
      path: '/service/receipts/payments',
      bodySchema: paymentSchema,
      operationId: 'purchaseServiceRecordPayment',
      summary: 'Pagamento (ou estorno) de parcela vindo do financeiro',
      handler: async (context) => {
        const body = context.body as z.output<typeof paymentSchema>
        return json(
          200,
          await receipts.recordPayment({
            companyId: companyOf(context),
            installmentNumber: body.installmentNumber,
            paidAmount: body.paidAmount,
            paidAt: body.paidAt,
            ...(body.receiptId ? { receiptId: body.receiptId } : {}),
            ...(body.payableRef ? { payableRef: body.payableRef } : {}),
          }),
        )
      },
    },
  ]
}

export function createPurchaseRoutes(params: CreatePurchaseRoutesParams): ModuleRouteTable {
  const scopes = params.module.config.scopes ?? {}
  const writeScopes = [...(scopes.write ?? DEFAULT_PURCHASE_SCOPES.write)]
  const approveScopes = [...(scopes.approve ?? DEFAULT_PURCHASE_SCOPES.approve)]
  const read: RouteAccess = {
    scope: 'admin',
    requiredScopes: [...(scopes.read ?? DEFAULT_PURCHASE_SCOPES.read), ...writeScopes, ...approveScopes],
  }
  const write: RouteAccess = { scope: 'admin', requiredScopes: writeScopes }
  const approve: RouteAccess = { scope: 'admin', requiredScopes: approveScopes }
  const service: RouteAccess = {
    scope: 'service',
    requiredScopes: [...(scopes.service ?? DEFAULT_PURCHASE_SCOPES.service)],
  }
  return [
    ...supplierRoutes(params.module, read, write),
    ...orderRoutes(params.module, read, write, approve),
    ...receiptRoutes(params.module, read, write),
    ...insightRoutes(params.module, read, write),
    ...serviceRoutes(params.module, service),
  ]
}
