/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export const BEDS24_PROVIDER_NAME = 'beds24'

export const BEDS24_API_URL = 'https://api.beds24.com/v2'

export const BEDS24_REQUEST_TIMEOUT_MS = 20_000

/** Token gerado pelo refresh token vale 24 h; renova com folga para não falhar no meio de um lote. */
export const BEDS24_TOKEN_RENEW_MARGIN_SECONDS = 600

/** A cota é por conta: 100 créditos a cada 5 min (200 por € 10/mês). Sem cabeçalho, espera a janela inteira. */
export const BEDS24_CREDIT_WINDOW_SECONDS = 300

export const BEDS24_WEBHOOK_SECRET_MIN_LENGTH = 32

export const BEDS24_WEBHOOK_SECRET_HEADER = 'x-beds24-webhook-secret'

export const BEDS24_WEBHOOK_SECRET_QUERY = 'secret'

/** Reconciliação de uma conta de pousada: 100 reservas por página, 20 páginas bastam com folga. */
export const BEDS24_MAX_BOOKING_PAGES = 20

export const BEDS24_HEADER = {
  TOKEN: 'token',
  ORGANIZATION: 'organization',
  REFRESH_TOKEN: 'refreshToken',
  CREDITS_REMAINING: ['x-fivemincreditlimit-remaining', 'x-five-min-limit-remaining'],
  CREDITS_RESETS_IN: ['x-fivemincreditlimit-resetsin', 'x-five-min-limit-resets-in'],
} as const

export const BEDS24_PATH = {
  TOKEN: '/authentication/token',
  PROPERTIES: '/properties',
  CALENDAR: '/inventory/rooms/calendar',
  BOOKINGS: '/bookings',
} as const

/** Todos os estados, para a reconciliação ver também os cancelamentos (o padrão da API os omite). */
export const BEDS24_ALL_BOOKING_STATUSES = ['confirmed', 'new', 'request', 'inquiry', 'cancelled', 'black'] as const

export const BEDS24_OVERRIDE = {
  NONE: 'none',
  BLACKOUT: 'blackout',
  NO_CHECK_IN: 'noCheckIn',
  NO_CHECK_OUT: 'noCheckOut',
  NO_CHECK_IN_OR_OUT: 'noCheckInOrCheckOut',
} as const
export type Beds24Override = (typeof BEDS24_OVERRIDE)[keyof typeof BEDS24_OVERRIDE]

export const BEDS24_USAGE_LIMIT_TEXT = 'usage limit'
