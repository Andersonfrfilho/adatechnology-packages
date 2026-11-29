/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { z } from 'zod'

const currencyCodeSchema = z.string().regex(/^[A-Z]{3}$/)

export const exchangeRateSchema = z.object({
  rate: z.number().positive().finite(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.string().min(1),
})

export const exchangeRatesSnapshotSchema = z.object({
  base: currencyCodeSchema,
  rates: z.record(currencyCodeSchema, exchangeRateSchema),
})

export const exchangeRatesResponseSchema = z.object({ data: exchangeRatesSnapshotSchema })
