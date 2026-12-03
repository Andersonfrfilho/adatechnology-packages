/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cobranças avulsas com o store em memória e o provedor falso.
 */

import { describe } from 'bun:test'

import { createInMemoryChargeStore } from '../testing/chargeTesting'
import { buildScenarioContext, registerChargeScenarios, registerHardeningScenarios } from './chargeScenarios'

describe('ChargeModule (store em memória)', () => {
  registerChargeScenarios(async (options) => buildScenarioContext({ store: createInMemoryChargeStore(), ...options }))
  registerHardeningScenarios(async (options) =>
    buildScenarioContext({ store: createInMemoryChargeStore(), ...options }),
  )
})
