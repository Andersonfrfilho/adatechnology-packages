/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cabeçalhos de autenticação. Com token de organização (Marketplace), o acesso à propriedade é o
 * token com `:p<propertyId>`. Com refresh token, troca por um token de 24 h e guarda até perto do fim.
 */

import { CHANNEL_SYNC_ERROR_CODES, ChannelSyncError } from '@adatechnology/scheduling-contracts'

import type { ResolvedBeds24Config } from './beds24Config'
import {
  BEDS24_HEADER,
  BEDS24_PATH,
  BEDS24_REQUEST_TIMEOUT_MS,
  BEDS24_TOKEN_RENEW_MARGIN_SECONDS,
} from './beds24Constants'
import { tokenResponseSchema } from './beds24Schemas'

export type Beds24TokenSource = {
  headers(): Promise<Record<string, string>>
  invalidate(): void
}

type CachedToken = { readonly token: string; readonly expiresAt: Date }

function unauthorized(message: string): ChannelSyncError {
  return new ChannelSyncError({ message, code: CHANNEL_SYNC_ERROR_CODES.UNAUTHORIZED, isTemporary: false })
}

async function exchangeRefreshToken(config: ResolvedBeds24Config, refreshToken: string): Promise<CachedToken> {
  let response: Response
  try {
    response = await config.fetch(`${config.apiUrl}${BEDS24_PATH.TOKEN}`, {
      method: 'GET',
      headers: { accept: 'application/json', [BEDS24_HEADER.REFRESH_TOKEN]: refreshToken },
      signal: AbortSignal.timeout(BEDS24_REQUEST_TIMEOUT_MS),
    })
  } catch {
    throw new ChannelSyncError({
      message: 'Beds24 fora do ar ao renovar o token',
      code: CHANNEL_SYNC_ERROR_CODES.TEMPORARY,
      isTemporary: true,
    })
  }
  if (!response.ok) {
    if (response.status >= 500) {
      throw new ChannelSyncError({
        message: `Beds24 falhou ao renovar o token (${response.status})`,
        code: CHANNEL_SYNC_ERROR_CODES.TEMPORARY,
        isTemporary: true,
      })
    }
    // Refresh token parado por 30 dias expira: o cliente precisa gerar outro convite.
    throw unauthorized(`Beds24 recusou o refresh token (${response.status}); gere um novo convite na conta`)
  }
  const parsed = tokenResponseSchema.safeParse(await response.json().catch(() => undefined))
  if (!parsed.success) throw unauthorized('Beds24 devolveu um token fora do formato esperado')
  const expiresAt = new Date(config.clock.now().getTime() + parsed.data.expiresIn * 1000)
  return { token: parsed.data.token, expiresAt }
}

export function createBeds24TokenSource(config: ResolvedBeds24Config): Beds24TokenSource {
  let memory: CachedToken | undefined
  const cacheKey = `beds24:property:${config.propertyId}`

  function isFresh(token: CachedToken | undefined): token is CachedToken {
    if (!token) return false
    return token.expiresAt.getTime() - config.clock.now().getTime() > BEDS24_TOKEN_RENEW_MARGIN_SECONDS * 1000
  }

  async function currentToken(refreshToken: string): Promise<string> {
    if (isFresh(memory)) return memory.token
    const cached = await config.tokenCache?.get(cacheKey)
    if (isFresh(cached)) {
      memory = cached
      return cached.token
    }
    memory = await exchangeRefreshToken(config, refreshToken)
    await config.tokenCache?.set(cacheKey, memory)
    return memory.token
  }

  return {
    async headers(): Promise<Record<string, string>> {
      const credentials = config.credentials
      if (credentials.kind === 'organization') {
        return {
          [BEDS24_HEADER.ORGANIZATION]: credentials.organization,
          [BEDS24_HEADER.TOKEN]: `${credentials.accessToken}:p${config.propertyId}`,
        }
      }
      return { [BEDS24_HEADER.TOKEN]: await currentToken(credentials.refreshToken) }
    },
    invalidate() {
      memory = undefined
    },
  }
}
