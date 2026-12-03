/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Rotas das cobranças avulsas: o webhook (público, autenticado pelo provedor) e a leitura de status.
 * Criar, cancelar e estornar NÃO têm rota aqui: quem pode fazer o quê é regra do host, que chama os
 * `useCases` depois da própria checagem de permissão (e de que a cobrança é da empresa da pessoa).
 */

import { z } from 'zod'

import { ROUTE_SCOPE } from '@adatechnology/module-http'
import type { ModuleRoute, ModuleRouteTable, RequestContext } from '@adatechnology/module-http'

import type { ChargeModule } from '../charges/ChargeModule'
import { toChargeDto, toChargeWithRefundsDto } from './chargeDto'
import { PAYMENT_SCOPE, PAYMENT_WEBHOOK_MAX_BYTES } from './routes'

export type CreateChargeRoutesParams = {
  readonly module: ChargeModule
  /** Prefixo dentro do `basePath` do host. Padrão: `/charges`. */
  readonly prefix?: string
  /**
   * A empresa da requisição (ex.: por subdomínio ou sessão), para o webhook E para a leitura: a leitura só
   * enxerga cobrança dessa empresa. Sem isto vale a `defaultTenantKey` do módulo.
   */
  readonly tenantKeyOf?: (context: RequestContext) => string | undefined
  readonly features?: { readonly webhooks?: boolean; readonly read?: boolean }
}

const listQuerySchema = z.object({ reference: z.string().min(1).max(200) })

const json = (body: unknown, status = 200) => ({ kind: 'json' as const, status, body })

export function createChargeRoutes(params: CreateChargeRoutesParams): ModuleRouteTable {
  const { module } = params
  const prefix = params.prefix ?? '/charges'
  const features = { webhooks: true, read: true, ...params.features }

  const webhookRoutes: ModuleRoute[] = [
    {
      method: 'POST',
      path: `${prefix}/webhooks/:provider`,
      scope: ROUTE_SCOPE.PUBLIC,
      operationId: 'receiveChargeWebhook',
      summary: 'Webhook do provedor para cobrança avulsa: grava, enfileira e responde 200',
      async handler(context) {
        const rawBody = context.rawBody ?? new Uint8Array()
        if (rawBody.length > PAYMENT_WEBHOOK_MAX_BYTES) {
          return json({ error: { code: 'PAYMENT_WEBHOOK_TOO_LARGE', message: 'Corpo grande demais.' } }, 413)
        }
        const tenantKey = params.tenantKeyOf?.(context)
        const result = await module.useCases.ingestWebhook({
          provider: context.params['provider'] ?? '',
          headers: context.headers,
          rawBody,
          ...(tenantKey ? { tenantKey } : {}),
        })
        return json({ data: { received: true, duplicate: result.duplicate } })
      },
    },
  ]

  const readRoutes: ModuleRoute[] = [
    {
      method: 'GET',
      path: `${prefix}/admin/charges`,
      scope: ROUTE_SCOPE.USER,
      requiredScopes: [PAYMENT_SCOPE.READ],
      querySchema: listQuerySchema,
      operationId: 'listChargesByReference',
      summary: 'Cobranças de uma referência do host, com status',
      async handler(context) {
        const query = context.query as unknown as z.infer<typeof listQuerySchema>
        const tenantKey = params.tenantKeyOf?.(context)
        const charges = await module.useCases.listByReference({
          reference: query.reference,
          ...(tenantKey ? { tenantKey } : {}),
        })
        return json({ data: charges.map(toChargeDto) })
      },
    },
    {
      method: 'GET',
      path: `${prefix}/admin/charges/:id`,
      scope: ROUTE_SCOPE.USER,
      requiredScopes: [PAYMENT_SCOPE.READ],
      operationId: 'getCharge',
      summary: 'Uma cobrança, com os estornos',
      async handler(context) {
        const id = context.params['id'] ?? ''
        // Da empresa da requisição: cobrança de outra empresa responde 404, como se não existisse (BOLA).
        const tenantKey = params.tenantKeyOf?.(context)
        const scope = tenantKey ? { tenantKey } : {}
        const charge = await module.useCases.getCharge({ id, ...scope })
        const refunds = await module.useCases.listRefunds({ chargeId: id, ...scope })
        return json({ data: toChargeWithRefundsDto(charge, refunds) })
      },
    },
  ]

  return [...(features.webhooks ? webhookRoutes : []), ...(features.read ? readRoutes : [])]
}
