/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { INFRA_CRON_SCHEDULE_KEY_PREFIX, INFRA_RESTART_POLICY_TTL_SECONDS } from '@adatechnology/infra-contracts'
import type {
  InfraCacheInterface,
  InfraCronScheduleStoreInterface,
  InfraServiceReference,
} from '@adatechnology/infra-contracts'

function keyOf(reference: InfraServiceReference): string {
  return `${INFRA_CRON_SCHEDULE_KEY_PREFIX}${reference.environmentId}:${reference.serviceId}`
}

/** Guarda a agenda cron original no cache do host. Ausente = nada a devolver no ligar. */
export class CronScheduleStore implements InfraCronScheduleStoreInterface {
  constructor(private readonly cache: InfraCacheInterface) {}

  async get(reference: InfraServiceReference): Promise<string | undefined> {
    const raw = await this.cache.get(keyOf(reference))
    return raw === null || raw === '' ? undefined : raw
  }

  async save(reference: InfraServiceReference, cronSchedule: string): Promise<void> {
    await this.cache.set(keyOf(reference), cronSchedule, INFRA_RESTART_POLICY_TTL_SECONDS)
  }

  async delete(reference: InfraServiceReference): Promise<void> {
    await this.cache.delete(keyOf(reference))
  }
}
