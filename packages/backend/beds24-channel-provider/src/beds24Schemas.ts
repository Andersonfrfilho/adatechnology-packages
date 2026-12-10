/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Respostas da Beds24 validadas na fronteira: o que vem de fora é entrada não confiável. Campos que
 * não usamos ficam de fora (`passthrough` não). Do hóspede só se lê nome, e-mail e telefone (minimização).
 */

import { z } from 'zod'

export const tokenResponseSchema = z.object({
  token: z.string().min(1),
  expiresIn: z.number().int().positive(),
})

export const errorResponseSchema = z.object({
  success: z.literal(false).optional(),
  code: z.number().optional(),
  error: z.string().optional(),
})

const roomSchema = z.object({
  id: z.number().int(),
  name: z.string().nullish(),
  qty: z.number().int().nullish(),
})

export const propertiesResponseSchema = z.object({
  data: z.array(z.object({ id: z.number().int(), roomTypes: z.array(roomSchema).nullish() })),
})

const postItemSchema = z.object({
  success: z.boolean(),
  errors: z.array(z.object({ field: z.string().nullish(), message: z.string().nullish() })).nullish(),
})

export const postResponseSchema = z.array(postItemSchema)

const civilDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const bookingSchema = z.object({
  id: z.number().int(),
  propertyId: z.number().int().nullish(),
  roomId: z.number().int(),
  unitId: z.number().int().nullish(),
  status: z.string(),
  arrival: civilDate,
  departure: civilDate,
  numAdult: z.number().int().nullish(),
  numChild: z.number().int().nullish(),
  price: z.number().nullish(),
  channel: z.string().nullish(),
  apiSource: z.string().nullish(),
  apiReference: z.string().nullish(),
  bookingTime: z.string().nullish(),
  modifiedTime: z.string().nullish(),
  firstName: z.string().nullish(),
  lastName: z.string().nullish(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
  mobile: z.string().nullish(),
})
export type Beds24Booking = z.infer<typeof bookingSchema>

export const bookingsResponseSchema = z.object({
  data: z.array(bookingSchema),
  pages: z.object({ nextPageExists: z.boolean() }).nullish(),
})

/** Corpo do webhook de reserva (versão 2): só o id interessa; o resto é buscado de novo na API. */
export const bookingWebhookSchema = z.object({
  booking: z.object({ id: z.number().int(), propertyId: z.number().int().nullish() }),
})
