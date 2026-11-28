/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Servidor MCP de estoque. Fala com a API do produto (nunca com o banco): a autorização, a empresa e a auditoria
 * continuam sendo da API, e o assistente só enxerga o que o usuário do token enxerga.
 */
import { McpServer } from '@modelcontextprotocol/server'
import {
  LOSS_CATEGORIES,
  RECORDABLE_LOSS_CATEGORIES,
  REPORT_BUCKETS,
  type StockLevelView,
} from '@adatechnology/stock-contracts'
import { z } from 'zod'

import { createStockApiClient, StockApiError, type StockApiClient } from './stock-api.client'
import {
  addCivilDays,
  civilDateIn,
  isUuid,
  resolveIngredient,
  startOfCivilDay,
  summarizeLossReport,
  toApiQuantity,
} from './stock-mcp.helpers'
import { SERVER_NAME, SERVER_VERSION, type ServerEnvironment } from './stock-mcp.constant'
import { createTokenProvider } from './token-provider'

const civilDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u)
const LEVEL_PAGE_SIZE = 100
const DEFAULT_REPORT_DAYS = 30

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean }

function json(title: string, value: unknown): ToolResult {
  return { content: [{ text: `${title}\n\n${JSON.stringify(value, null, 2)}`, type: 'text' }] }
}

function failure(error: unknown): ToolResult {
  const message = error instanceof Error ? error.message : String(error)
  return { content: [{ text: `Erro: ${message}`, type: 'text' }], isError: true }
}

/** Todos os saldos (para achar insumo por nome); páginas em paralelo depois da primeira. */
async function loadAllLevels(api: StockApiClient): Promise<StockLevelView[]> {
  const first = await api.listLevels({ page: 1, pageSize: LEVEL_PAGE_SIZE })
  const pages = Array.from({ length: first.pagination.totalPages - 1 }, (_unused, index) => index + 2)
  const rest = await Promise.all(pages.map((page) => api.listLevels({ page, pageSize: LEVEL_PAGE_SIZE })))
  return [first, ...rest].flatMap((result) => [...result.data])
}

async function ingredientIdOf(api: StockApiClient, reference: string): Promise<string> {
  if (isUuid(reference)) return reference
  return resolveIngredient(await loadAllLevels(api), reference).ingredientId
}

type Context = {
  readonly server: McpServer
  readonly api: StockApiClient
  readonly environment: ServerEnvironment
  readonly today: () => string
}

function registerReadTools({ server, api, environment, today }: Context): void {
  server.registerTool(
    'list_stock_levels',
    {
      description:
        'Saldos de estoque por insumo, os abaixo do mínimo primeiro. Use belowMinimum=true para "o que está acabando" ' +
        'ou "o que preciso comprar".',
      inputSchema: z.object({
        belowMinimum: z.boolean().optional().describe('Só os abaixo do estoque mínimo'),
        page: z.number().int().min(1).optional(),
      }),
    },
    async ({ belowMinimum, page }) => {
      try {
        const result = await api.listLevels({
          page: page ?? 1,
          pageSize: LEVEL_PAGE_SIZE,
          ...(belowMinimum ? { belowMinimum } : {}),
        })
        return json(`${result.pagination.total} insumo(s)${belowMinimum ? ' abaixo do mínimo' : ''}.`, result)
      } catch (error) {
        return failure(error)
      }
    },
  )

  server.registerTool(
    'list_expiring_batches',
    {
      description:
        'Lotes com saldo que vencem nos próximos dias (os já vencidos também aparecem), o que vence antes primeiro.',
      inputSchema: z.object({
        withinDays: z.number().int().min(0).max(365).optional().describe('Janela em dias. Padrão 7'),
        ingredient: z.string().min(1).optional().describe('Nome ou id do insumo'),
      }),
    },
    async ({ ingredient, withinDays }) => {
      try {
        const ingredientId = ingredient ? await ingredientIdOf(api, ingredient) : undefined
        const result = await api.listBatches({
          expiringWithinDays: withinDays ?? 7,
          pageSize: 100,
          ...(ingredientId ? { ingredientId } : {}),
        })
        return json(`${result.pagination.total} lote(s) vencendo em até ${withinDays ?? 7} dia(s).`, result)
      } catch (error) {
        return failure(error)
      }
    },
  )

  server.registerTool(
    'get_losses_report',
    {
      description:
        'Perdas e diferenças de inventário em dinheiro no período: total, por categoria, por insumo e tendência. ' +
        'Valor pelo custo do lote (ou do insumo). Use para "quanto perdi este mês" ou "o que mais estraga".',
      inputSchema: z.object({
        from: civilDate.optional().describe('Primeiro dia (yyyy-mm-dd). Padrão: 30 dias atrás'),
        to: civilDate.optional().describe('Último dia, incluído (yyyy-mm-dd). Padrão: hoje'),
        category: z.enum(LOSS_CATEGORIES).optional(),
        bucket: z.enum(REPORT_BUCKETS).optional().describe('Agrupar a tendência por day, week ou month'),
        ingredient: z.string().min(1).optional().describe('Nome ou id do insumo'),
      }),
    },
    async ({ bucket, category, from, ingredient, to }) => {
      try {
        const lastDay = to ?? today()
        const firstDay = from ?? addCivilDays(lastDay, -(DEFAULT_REPORT_DAYS - 1))
        const timeZone = environment.STOCK_TIME_ZONE
        const ingredientId = ingredient ? await ingredientIdOf(api, ingredient) : undefined
        const report = await api.getLossReport({
          from: startOfCivilDay({ civilDate: firstDay, timeZone }),
          to: startOfCivilDay({ civilDate: addCivilDays(lastDay, 1), timeZone }),
          timeZone,
          bucket: bucket ?? 'day',
          pageSize: 100,
          ...(category ? { category } : {}),
          ...(ingredientId ? { ingredientId } : {}),
        })
        return json(summarizeLossReport({ report, currency: environment.STOCK_CURRENCY }), report)
      } catch (error) {
        return failure(error)
      }
    },
  )

  server.registerTool(
    'list_suppliers',
    {
      description: 'Fornecedores da empresa (nome, documento, contato), com o id de cada um.',
      inputSchema: z.object({
        search: z.string().max(100).optional().describe('Nome, documento, contato ou e-mail'),
        onlyActive: z.boolean().optional(),
      }),
    },
    async ({ onlyActive, search }) => {
      try {
        const result = await api.listSuppliers({
          pageSize: 100,
          ...(search ? { search } : {}),
          ...(onlyActive ? { isActive: true } : {}),
        })
        return json(`${result.pagination.total} fornecedor(es).`, result.data)
      } catch (error) {
        return failure(error)
      }
    },
  )

  server.registerTool(
    'list_last_purchase_prices',
    {
      description:
        'Último custo pago e data por insumo e fornecedor (das entradas de lote), e os fornecedores preferidos do insumo. ' +
        'Base para "de quem comprar" e "quanto paguei da última vez".',
      inputSchema: z.object({
        ingredient: z.string().min(1).optional().describe('Nome ou id do insumo'),
        supplierId: z.string().uuid().optional(),
      }),
    },
    async ({ ingredient, supplierId }) => {
      try {
        const ingredientId = ingredient ? await ingredientIdOf(api, ingredient) : undefined
        const [purchases, preferred] = await Promise.all([
          api.listLastPurchases({
            pageSize: 100,
            ...(ingredientId ? { ingredientId } : {}),
            ...(supplierId ? { supplierId } : {}),
          }),
          ingredientId ? api.listIngredientSuppliers(ingredientId) : Promise.resolve(undefined),
        ])
        return json(`${purchases.pagination.total} último(s) preço(s).`, {
          lastPurchases: purchases.data,
          preferredSuppliers: preferred,
        })
      } catch (error) {
        return failure(error)
      }
    },
  )
}

function registerWriteTools({ server, api }: Context): void {
  server.registerTool(
    'record_stock_loss',
    {
      description:
        'Registra perda de estoque (estragou, caiu, venceu, preparo, furto…). Sai do lote dado ou dos que vencem antes. ' +
        'Confirme insumo, quantidade e motivo com o usuário antes.',
      inputSchema: z.object({
        ingredient: z.string().min(1).describe('Nome ou id do insumo'),
        quantity: z.string().min(1).describe('Quantidade, ex.: "1,5" ou "2"'),
        unit: z
          .string()
          .min(1)
          .max(8)
          .optional()
          .describe('Unidade compatível (g, kg, ml, l, un…). Padrão: a do insumo'),
        category: z
          .enum(RECORDABLE_LOSS_CATEGORIES)
          .describe('expired, spoiled, damaged, preparation, theft, unexplained ou other'),
        reason: z.string().min(1).max(255),
        batchId: z.string().uuid().optional(),
      }),
    },
    async (input) => {
      try {
        const ingredientId = await ingredientIdOf(api, input.ingredient)
        const level = await api.recordLoss({
          ingredientId,
          quantity: toApiQuantity(input.quantity),
          category: input.category,
          reason: input.reason.trim(),
          ...(input.unit ? { unit: input.unit } : {}),
          ...(input.batchId ? { batchId: input.batchId } : {}),
        })
        return json(`Perda registrada. Saldo agora: ${level.quantity} ${level.unit}.`, level)
      } catch (error) {
        return failure(error)
      }
    },
  )

  server.registerTool(
    'write_off_expired_batches',
    {
      description:
        'Baixa como perda (categoria expired) o saldo de lotes vencidos: um lote (batchId) ou todos os vencidos. ' +
        'Idempotente. Confirme com o usuário antes.',
      inputSchema: z.object({ batchId: z.string().uuid().optional() }),
    },
    async ({ batchId }) => {
      try {
        const result = await api.writeOffExpired(batchId ? { batchId } : {})
        return json(
          `${result.writtenOff.length} lote(s) baixado(s); ${result.alreadyWrittenOff} já baixado(s) antes.`,
          result,
        )
      } catch (error) {
        return failure(error)
      }
    },
  )
}

export function createStockMcpServer(
  environment: ServerEnvironment,
  dependencies: { readonly api?: StockApiClient; readonly now?: () => Date } = {},
): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION })
  const api = dependencies.api ?? createStockApiClient({ environment, tokens: createTokenProvider(environment) })
  const today = () =>
    civilDateIn({ instant: (dependencies.now ?? (() => new Date()))(), timeZone: environment.STOCK_TIME_ZONE })
  const context: Context = { server, api, environment, today }
  registerReadTools(context)
  if (environment.STOCK_MCP_READ_ONLY) return server
  registerWriteTools(context)
  return server
}

export { StockApiError }
