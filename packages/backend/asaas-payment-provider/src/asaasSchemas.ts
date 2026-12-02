/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Só os campos que o plugin usa. Resposta de terceiro é entrada não confiável: tudo passa por aqui.
 */

import { z } from 'zod'

const optionalText = z.string().nullish()

export const customerListSchema = z.object({ data: z.array(z.object({ id: z.string() })) })
export const customerSchema = z.object({ id: z.string() })

export const paymentSchema = z.object({
  id: z.string(),
  status: optionalText,
  value: z.number().nullish(),
  billingType: optionalText,
  externalReference: optionalText,
  invoiceUrl: optionalText,
  bankSlipUrl: optionalText,
  dueDate: optionalText,
})
export type AsaasPayment = z.infer<typeof paymentSchema>

export const paymentListSchema = z.object({ data: z.array(paymentSchema) })

export const pixQrCodeSchema = z.object({
  encodedImage: optionalText,
  payload: z.string().min(1),
  expirationDate: optionalText,
})

export const identificationFieldSchema = z.object({
  identificationField: optionalText,
  barCode: optionalText,
})

export const refundSchema = z.object({
  id: z.string().nullish(),
  status: optionalText,
  value: z.number().nullish(),
  description: optionalText,
  dateCreated: optionalText,
})
export type AsaasRefund = z.infer<typeof refundSchema>
export const refundListSchema = z.object({ data: z.array(refundSchema) })

export const paymentLinkSchema = z.object({
  id: z.string(),
  url: z.string().nullish(),
  billingType: optionalText,
  value: z.number().nullish(),
  endDate: optionalText,
  externalReference: optionalText,
})
export type AsaasPaymentLink = z.infer<typeof paymentLinkSchema>

export const paymentLinkListSchema = z.object({ data: z.array(paymentLinkSchema) })

export const errorBodySchema = z.object({
  errors: z.array(z.object({ code: z.string().nullish(), description: z.string().nullish() })),
})

export const webhookPayloadSchema = z.object({
  id: z.string().min(1),
  event: z.string().min(1),
  dateCreated: optionalText,
  payment: z
    .object({
      id: z.string().min(1),
      value: z.number().nullish(),
      billingType: optionalText,
      externalReference: optionalText,
      paymentLink: optionalText,
    })
    .optional(),
})
