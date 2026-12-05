/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, test } from 'bun:test'

import {
  CHARGE_KIND_VALUES,
  CHARGE_STATUS_VALUES,
  REFUND_STATUS_VALUES,
  supportsPreAuthorization,
  supportsRefunds,
  supportsResume,
} from './charges'
import type { ChargeProviderPort } from './charges'

const base: ChargeProviderPort = {
  chargeKinds: ['pix'],
  createCharge: async () => {
    throw new Error('não usado')
  },
}

describe('supportsRefunds', () => {
  test('provedor sem refundCharge não estorna', () => {
    expect(supportsRefunds(base)).toBe(false)
  })

  test('provedor com refundCharge estorna', () => {
    expect(
      supportsRefunds({
        ...base,
        refundCharge: async () => {
          throw new Error('não usado')
        },
      }),
    ).toBe(true)
  })

  test('estados do estorno', () => {
    expect(REFUND_STATUS_VALUES).toEqual(['approved', 'pending', 'failed'])
  })
})

describe('supportsPreAuthorization', () => {
  const never = async (): Promise<never> => {
    throw new Error('não usado')
  }

  test('exige pré-autorizar e capturar juntos', () => {
    expect(supportsPreAuthorization(base)).toBe(false)
    expect(supportsPreAuthorization({ ...base, preAuthorize: never })).toBe(false)
    expect(supportsPreAuthorization({ ...base, preAuthorize: never, captureCharge: never })).toBe(true)
  })
})

describe('supportsResume', () => {
  test('só com resumeCharge', () => {
    expect(supportsResume(base)).toBe(false)
    expect(
      supportsResume({
        ...base,
        resumeCharge: async () => {
          throw new Error('não usado')
        },
      }),
    ).toBe(true)
  })
})

describe('vocabulário da cobrança', () => {
  test('boleto, embutida e autorizada existem', () => {
    expect(CHARGE_KIND_VALUES).toEqual(['pix', 'payment_link', 'boleto', 'embedded'])
    expect(CHARGE_STATUS_VALUES).toContain('authorized')
  })
})
