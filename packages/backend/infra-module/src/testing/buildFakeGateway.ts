/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { RAILWAY_INFRA_PRICING } from '../drivers/railway/railwayPricing.constant'
import type { InfraGatewayInterface } from '@adatechnology/infra-contracts'
import type { InfraProject, InfraServiceInstance } from '@adatechnology/infra-contracts'

export type FakeGateway = InfraGatewayInterface & {
  readonly events: string[]
  inventoryReads: number
  environmentReads: number
}

export type FakeGatewayOptions = {
  readonly projects: readonly InfraProject[]
  /** Estado devolvido na n-esima leitura do ambiente (1-based). */
  readonly environmentServices?: (readNumber: number) => readonly InfraServiceInstance[]
  /** Devolve um erro para fazer a mutation `stop:dep-x`/`restart:dep-x`/`redeploy:env/svc` lancar. */
  readonly failMutation?: (mutation: string) => Error | undefined
  /** Segura as mutations ate a promise resolver. */
  readonly gate?: Promise<void>
}

const UNUSED_GATEWAY_METHODS = {
  async getBillingCycle() {
    throw new Error('not used')
  },
  async getUsage() {
    return []
  },
  async getEstimatedUsage() {
    return []
  },
  async verifyAccess() {
    return 'ok' as const
  },
}

/** Fake em memoria do gateway: registra TODA mutation em `events`. */
export function buildFakeGateway(options: FakeGatewayOptions): FakeGateway {
  const events: string[] = []
  const fake = { events, inventoryReads: 0, environmentReads: 0 }

  async function mutate(mutation: string): Promise<void> {
    events.push(mutation)
    if (options.gate) await options.gate
    const failure = options.failMutation?.(mutation)
    if (failure) throw failure
  }

  return Object.assign(fake, {
    pricing: RAILWAY_INFRA_PRICING,
    async listInventory() {
      fake.inventoryReads += 1
      return options.projects
    },
    async getEnvironmentServices() {
      fake.environmentReads += 1
      events.push('read')
      const provider = options.environmentServices
      return provider ? provider(fake.environmentReads) : []
    },
    stopDeployment: ({ deploymentId }: { deploymentId: string }) => mutate(`stop:${deploymentId}`),
    getRestartPolicy: async () => ({ type: 'ON_FAILURE' as const, maxRetries: 10 }),
    setRestartPolicy: ({ policy }: { policy: { type: string } }) => mutate(`policy:${policy.type}`),
    getCronSchedule: async () => null,
    setCronSchedule: ({ cronSchedule }: { cronSchedule: string }) => mutate(`cron:${cronSchedule}`),
    removeDeployment: ({ deploymentId }: { deploymentId: string }) => mutate(`remove:${deploymentId}`),
    restartDeployment: ({ deploymentId }: { deploymentId: string }) => mutate(`restart:${deploymentId}`),
    redeployService: ({ environmentId, serviceId }: { environmentId: string; serviceId: string }) =>
      mutate(`redeploy:${environmentId}/${serviceId}`),
    ...UNUSED_GATEWAY_METHODS,
  })
}
