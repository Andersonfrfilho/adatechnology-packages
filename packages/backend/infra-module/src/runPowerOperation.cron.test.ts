/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import { INFRA_CRON_PAUSED_SCHEDULE, INFRA_POWER_DIRECTION } from '@adatechnology/infra-contracts'
import type { InfraGatewayInterface, InfraServiceInstance } from '@adatechnology/infra-contracts'
import { RunPowerOperation } from './runPowerOperation'

const ENVIRONMENT_ID = 'env-1'
const ORIGINAL_SCHEDULE = '*/5 * * * *'

function buildCronService(overrides: Partial<InfraServiceInstance> = {}): InfraServiceInstance {
  return { serviceId: 'svc-cron', serviceName: 'cron', ...overrides } as InfraServiceInstance
}

function buildHarness(initialSchedule: string | null) {
  const events: string[] = []
  let schedule = initialSchedule
  const stored = new Map<string, string>()
  const gateway = {
    getRestartPolicy: async () => ({ type: 'NEVER' }),
    setRestartPolicy: async () => undefined,
    getEnvironmentServices: async () => [],
    getCronSchedule: async () => schedule,
    setCronSchedule: async ({ cronSchedule }: { cronSchedule: string }) => {
      schedule = cronSchedule
      events.push(`cron:${cronSchedule}`)
    },
    stopDeployment: async ({ deploymentId }: { deploymentId: string }) => void events.push(`stop:${deploymentId}`),
    restartDeployment: async ({ deploymentId }: { deploymentId: string }) =>
      void events.push(`restart:${deploymentId}`),
    redeployService: async ({ serviceId }: { serviceId: string }) => void events.push(`redeploy:${serviceId}`),
  } as unknown as InfraGatewayInterface
  const cronScheduleStore = {
    get: async (ref: { serviceId: string }) => stored.get(ref.serviceId),
    save: async (ref: { serviceId: string }, value: string) => void stored.set(ref.serviceId, value),
    delete: async (ref: { serviceId: string }) => void stored.delete(ref.serviceId),
  }
  const operation = new RunPowerOperation({
    gateway,
    sleep: async () => undefined,
    databaseWaitSeconds: 1,
    cronScheduleStore,
  })
  const run = (
    direction: typeof INFRA_POWER_DIRECTION.OFF | typeof INFRA_POWER_DIRECTION.ON,
    service: InfraServiceInstance,
  ) =>
    operation.execute({
      direction,
      environmentId: ENVIRONMENT_ID,
      services: [service],
      onProgress: async () => undefined,
    })
  return { events, stored, run, getSchedule: () => schedule }
}

describe('RunPowerOperation (serviço com agenda cron)', () => {
  it('desligar guarda a agenda e troca pela de pausa, mesmo com o serviço já parado', async () => {
    const harness = buildHarness(ORIGINAL_SCHEDULE)

    await harness.run(INFRA_POWER_DIRECTION.OFF, buildCronService())

    expect(harness.getSchedule()).toBe(INFRA_CRON_PAUSED_SCHEDULE)
    expect(harness.stored.get('svc-cron')).toBe(ORIGINAL_SCHEDULE)
  })

  it('desligar duas vezes não sobrescreve a agenda guardada com a de pausa', async () => {
    const harness = buildHarness(ORIGINAL_SCHEDULE)

    await harness.run(INFRA_POWER_DIRECTION.OFF, buildCronService())
    await harness.run(INFRA_POWER_DIRECTION.OFF, buildCronService())

    expect(harness.stored.get('svc-cron')).toBe(ORIGINAL_SCHEDULE)
  })

  it('ligar devolve a agenda original e limpa o que estava guardado', async () => {
    const harness = buildHarness(ORIGINAL_SCHEDULE)
    await harness.run(INFRA_POWER_DIRECTION.OFF, buildCronService())

    await harness.run(INFRA_POWER_DIRECTION.ON, buildCronService())

    expect(harness.getSchedule()).toBe(ORIGINAL_SCHEDULE)
    expect(harness.stored.has('svc-cron')).toBe(false)
  })

  it('serviço sem agenda cron não é tocado', async () => {
    const harness = buildHarness(null)

    await harness.run(INFRA_POWER_DIRECTION.OFF, buildCronService())

    expect(harness.events.filter((event) => event.startsWith('cron:'))).toEqual([])
    expect(harness.stored.size).toBe(0)
  })
})
