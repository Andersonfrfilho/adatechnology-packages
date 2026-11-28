/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  createSupplierSchema,
  ingredientSupplierSchema,
  lastPurchasesQuerySchema,
  listSuppliersQuerySchema,
  StockIngredientNotFoundError,
  StockSupplierNotFoundError,
  updateSupplierSchema,
  type CreateSupplierData,
  type IngredientSupplierData,
  type LastPurchasesQuery,
  type ListSuppliersQuery,
  type UpdateSupplierData,
} from '@adatechnology/stock-contracts'
import type { ModuleRoute, RequestContext } from '@adatechnology/module-http'

import type { StockModule } from '../StockModule'
import { json, requireCompany, uuidParam, type RouteAccess } from './requireCompany'

const ingredientId = (context: RequestContext) =>
  uuidParam(context, 'ingredientId', (value) => new StockIngredientNotFoundError(value))
const supplierId = (context: RequestContext, name = 'id') =>
  uuidParam(context, name, (value) => new StockSupplierNotFoundError(value))

export function buildSupplierRoutes(module: StockModule, read: RouteAccess, write: RouteAccess): ModuleRoute[] {
  const { useCases } = module
  return [
    {
      ...read,
      method: 'GET',
      path: '/suppliers',
      querySchema: listSuppliersQuerySchema,
      operationId: 'stockListSuppliers',
      summary: 'Fornecedores (busca, ativos, ordenação, paginação)',
      handler: async (context) =>
        json(
          200,
          await useCases.listSuppliers.execute({
            companyId: requireCompany(context),
            query: context.query as unknown as ListSuppliersQuery,
          }),
        ),
    },
    {
      ...write,
      method: 'POST',
      path: '/suppliers',
      bodySchema: createSupplierSchema,
      operationId: 'stockCreateSupplier',
      summary: 'Cadastra fornecedor',
      handler: async (context) =>
        json(
          201,
          await useCases.createSupplier.execute({
            companyId: requireCompany(context),
            input: context.body as CreateSupplierData,
          }),
        ),
    },
    {
      ...read,
      method: 'GET',
      path: '/suppliers/:id',
      operationId: 'stockGetSupplier',
      summary: 'Fornecedor',
      handler: async (context) =>
        json(200, await useCases.getSupplier.execute({ companyId: requireCompany(context), id: supplierId(context) })),
    },
    {
      ...write,
      method: 'PATCH',
      path: '/suppliers/:id',
      bodySchema: updateSupplierSchema,
      operationId: 'stockUpdateSupplier',
      summary: 'Altera fornecedor (só os campos enviados; `isActive: false` desativa)',
      handler: async (context) =>
        json(
          200,
          await useCases.updateSupplier.execute({
            companyId: requireCompany(context),
            id: supplierId(context),
            input: context.body as UpdateSupplierData,
          }),
        ),
    },
    {
      ...write,
      method: 'DELETE',
      path: '/suppliers/:id',
      operationId: 'stockDeleteSupplier',
      summary: 'Exclui fornecedor sem entradas (com entradas: 409, desative)',
      handler: async (context) => {
        await useCases.deleteSupplier.execute({ companyId: requireCompany(context), id: supplierId(context) })
        return { kind: 'empty', status: 204 }
      },
    },
    {
      ...read,
      method: 'GET',
      path: '/ingredients/:ingredientId/suppliers',
      operationId: 'stockListIngredientSuppliers',
      summary: 'Fornecedores preferidos do insumo, com o último preço pago',
      handler: async (context) =>
        json(
          200,
          await useCases.listIngredientSuppliers.execute({
            companyId: requireCompany(context),
            ingredientId: ingredientId(context),
          }),
        ),
    },
    {
      ...write,
      method: 'PUT',
      path: '/ingredients/:ingredientId/suppliers/:supplierId',
      bodySchema: ingredientSupplierSchema,
      operationId: 'stockSetIngredientSupplier',
      summary: 'Liga (ou atualiza) fornecedor preferido do insumo: código, embalagem, último preço, prioridade',
      handler: async (context) =>
        json(
          200,
          await useCases.setIngredientSupplier.execute({
            companyId: requireCompany(context),
            ingredientId: ingredientId(context),
            supplierId: supplierId(context, 'supplierId'),
            input: context.body as IngredientSupplierData,
          }),
        ),
    },
    {
      ...write,
      method: 'DELETE',
      path: '/ingredients/:ingredientId/suppliers/:supplierId',
      operationId: 'stockRemoveIngredientSupplier',
      summary: 'Desliga fornecedor do insumo',
      handler: async (context) => {
        await useCases.removeIngredientSupplier.execute({
          companyId: requireCompany(context),
          ingredientId: ingredientId(context),
          supplierId: supplierId(context, 'supplierId'),
        })
        return { kind: 'empty', status: 204 }
      },
    },
    {
      ...read,
      method: 'GET',
      path: '/purchases/last-prices',
      querySchema: lastPurchasesQuerySchema,
      operationId: 'stockListLastPurchases',
      summary: 'Último custo pago e data por insumo e fornecedor (dos lotes recebidos)',
      handler: async (context) =>
        json(
          200,
          await useCases.listLastPurchases.execute({
            companyId: requireCompany(context),
            query: context.query as unknown as LastPurchasesQuery,
          }),
        ),
    },
  ]
}
