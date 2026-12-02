/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, test } from 'bun:test'

import {
  isTemporaryPaymentError,
  PaymentChargeConflictError,
  PaymentConfigInvalidError,
  PaymentOutcomeUnknownError,
  PaymentProviderUnavailableError,
} from './errors'

describe('erros de provedor', () => {
  test('só indisponível é seguro de repetir', () => {
    expect(isTemporaryPaymentError(new PaymentProviderUnavailableError('x', 'rede'))).toBe(true)
    expect(isTemporaryPaymentError(new PaymentOutcomeUnknownError('x', 'timeout'))).toBe(false)
    expect(isTemporaryPaymentError(new PaymentChargeConflictError('x', 'valor'))).toBe(false)
    expect(isTemporaryPaymentError(new PaymentConfigInvalidError('x'))).toBe(false)
    expect(isTemporaryPaymentError(new Error('x'))).toBe(false)
  })

  test('status HTTP', () => {
    expect(new PaymentProviderUnavailableError('x', 'r').statusCode).toBe(503)
    expect(new PaymentOutcomeUnknownError('x', 'r').statusCode).toBe(504)
    expect(new PaymentChargeConflictError('x', 'r').statusCode).toBe(409)
  })
})
