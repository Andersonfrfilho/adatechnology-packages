/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Os dois "gravadores antigos" abaixo são cópias fiéis do código que gerou os dados em produção
 * (`infraSecretCipher.sealSecret` do infra-module e `SecretCipher.encrypt` do comandada). O leitor do
 * pacote tem de abrir o que eles gravaram, byte a byte.
 */
import { describe, expect, test } from 'bun:test'
import { createCipheriv, createHash, randomBytes, scryptSync } from 'node:crypto'

import {
  CryptographyConfigurationError,
  CryptographyInputError,
  SecretEnvelopeError,
  createCryptography,
  createSecrets,
} from '../src'

const INFRA_KEY = new Uint8Array(randomBytes(32))
const SCRYPT_SECRET = 'app-secret-de-teste-nao-e-real'
const SCRYPT_SALT = 'fiscal-cert'
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
const bytes = (value: string) => new TextEncoder().encode(value)

function legacyInfraSeal(input: { key: Uint8Array; plaintext: string; provider: string; workspaceId: string }) {
  const keyId = createHash('sha256').update(input.key).digest().subarray(0, 8).toString('hex')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', input.key, iv, { authTagLength: 16 })
  cipher.setAAD(Buffer.from(`ada.infra.railway-token|${keyId}|${input.provider}|${input.workspaceId}`, 'utf8'))
  const data = Buffer.concat([cipher.update(input.plaintext, 'utf8'), cipher.final()])
  return [
    'v1',
    keyId,
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    data.toString('base64url'),
  ].join('.')
}

function legacyComandadaEncrypt(plaintext: string, secret = SCRYPT_SECRET) {
  const key = scryptSync(secret, SCRYPT_SALT, 32)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return `${iv.toString('base64')}.${cipher.getAuthTag().toString('base64')}.${encrypted.toString('base64')}`
}

const secrets = createSecrets({
  keyRing: { activeKeyId: 'k-2026-12', keys: { 'k-2026-12': new Uint8Array(randomBytes(32)) } },
  legacy: {
    infraSecretV1: { key: INFRA_KEY },
    scryptAesGcm: { secret: SCRYPT_SECRET, salt: SCRYPT_SALT },
  },
})

function rejectionOf(run: () => unknown): string | undefined {
  try {
    run()
  } catch (error) {
    if (error instanceof CryptographyInputError) return error.reason
    throw error
  }
  return undefined
}

describe('secrets: envelope atual', () => {
  test('sela e abre com o mesmo AAD', async () => {
    const aad = bytes('tenant-1|provider-x')
    const envelope = await secrets.seal({ plaintext: bytes('token-railway'), additionalAuthenticatedData: aad })
    expect(envelope.keyId).toBe('k-2026-12')
    expect(JSON.stringify(envelope)).not.toContain('token-railway')
    expect(text(await secrets.open({ envelope, additionalAuthenticatedData: aad }))).toBe('token-railway')
  })

  test('AAD de outro dono não abre', async () => {
    const envelope = await secrets.seal({ plaintext: bytes('x'), additionalAuthenticatedData: bytes('tenant-1') })
    await expect(secrets.open({ envelope, additionalAuthenticatedData: bytes('tenant-2') })).rejects.toBeInstanceOf(
      SecretEnvelopeError,
    )
  })

  test('sem chaveiro, selar é erro de configuração', async () => {
    const onlyLegacy = createSecrets({ legacy: { scryptAesGcm: { secret: SCRYPT_SECRET, salt: SCRYPT_SALT } } })
    await expect(
      onlyLegacy.seal({ plaintext: bytes('x'), additionalAuthenticatedData: bytes('a') }),
    ).rejects.toBeInstanceOf(CryptographyConfigurationError)
  })
})

describe('secrets: leitura do formato do infra-module (api-ada)', () => {
  test('abre o que o infraSecretCipher gravou', () => {
    const sealed = legacyInfraSeal({
      key: INFRA_KEY,
      plaintext: 'railway-token',
      provider: 'railway',
      workspaceId: 'w1',
    })
    expect(
      text(secrets.openLegacy({ format: 'infra-secret-v1', sealed, provider: 'railway', workspaceId: 'w1' })),
    ).toBe('railway-token')
  })

  test('workspace trocado falha na autenticação', () => {
    const sealed = legacyInfraSeal({ key: INFRA_KEY, plaintext: 't', provider: 'railway', workspaceId: 'w1' })
    expect(
      rejectionOf(() =>
        secrets.openLegacy({ format: 'infra-secret-v1', sealed, provider: 'railway', workspaceId: 'w2' }),
      ),
    ).toBe('legacy_authentication_failed')
  })

  test('chave de outro ambiente é key_mismatch, antes de decifrar', () => {
    const sealed = legacyInfraSeal({
      key: new Uint8Array(randomBytes(32)),
      plaintext: 't',
      provider: 'p',
      workspaceId: 'w',
    })
    expect(
      rejectionOf(() => secrets.openLegacy({ format: 'infra-secret-v1', sealed, provider: 'p', workspaceId: 'w' })),
    ).toBe('legacy_key_mismatch')
  })

  test('formato quebrado é malformed', () => {
    for (const sealed of ['', 'v2.a.b.c.d', 'v1.a.b.c', 'v1.x.y.z.w.v']) {
      expect(
        rejectionOf(() => secrets.openLegacy({ format: 'infra-secret-v1', sealed, provider: 'p', workspaceId: 'w' })),
      ).toBe('legacy_malformed')
    }
  })

  test('chave com tamanho errado recusa a configuração', () => {
    expect(() => createSecrets({ legacy: { infraSecretV1: { key: new Uint8Array(16) } } })).toThrow(
      CryptographyConfigurationError,
    )
  })
})

describe('secrets: leitura do formato do comandada (SecretCipher)', () => {
  test('abre o que o SecretCipher gravou', () => {
    const sealed = legacyComandadaEncrypt('{"senha":"certificado"}')
    expect(text(secrets.openLegacy({ format: 'scrypt-aes-gcm', sealed }))).toBe('{"senha":"certificado"}')
  })

  test('outro APP_SECRET falha na autenticação', () => {
    const sealed = legacyComandadaEncrypt('x', 'outro-segredo')
    expect(rejectionOf(() => secrets.openLegacy({ format: 'scrypt-aes-gcm', sealed }))).toBe(
      'legacy_authentication_failed',
    )
  })

  test('dado adulterado falha na autenticação', () => {
    const [iv, tag, data] = legacyComandadaEncrypt('valor').split('.')
    const flipped = Buffer.from(data ?? '', 'base64')
    flipped[0] = (flipped[0] ?? 0) ^ 1
    const sealed = `${iv}.${tag}.${flipped.toString('base64')}`
    expect(rejectionOf(() => secrets.openLegacy({ format: 'scrypt-aes-gcm', sealed }))).toBe(
      'legacy_authentication_failed',
    )
  })

  test('formato quebrado é malformed', () => {
    for (const sealed of [
      '',
      'a.b',
      'a.b.c.d',
      `${Buffer.alloc(8).toString('base64')}.${Buffer.alloc(16).toString('base64')}.AA==`,
    ]) {
      expect(rejectionOf(() => secrets.openLegacy({ format: 'scrypt-aes-gcm', sealed }))).toBe('legacy_malformed')
    }
  })
})

describe('secrets: migração e configuração', () => {
  test('lê o antigo e regrava no envelope atual', async () => {
    const plaintext = secrets.openLegacy({ format: 'scrypt-aes-gcm', sealed: legacyComandadaEncrypt('cert-pass') })
    const aad = bytes('company-1|fiscal')
    const envelope = await secrets.seal({ plaintext, additionalAuthenticatedData: aad })
    expect(text(await secrets.open({ envelope, additionalAuthenticatedData: aad }))).toBe('cert-pass')
  })

  test('formato antigo não configurado é erro de configuração', () => {
    const onlyEnvelope = createSecrets({})
    expect(() => onlyEnvelope.openLegacy({ format: 'scrypt-aes-gcm', sealed: 'a.b.c' })).toThrow(
      CryptographyConfigurationError,
    )
  })

  test('erros nunca carregam segredo, chave ou texto cifrado', () => {
    const sealed = legacyComandadaEncrypt('segredo-que-nao-pode-vazar', 'outro')
    try {
      secrets.openLegacy({ format: 'scrypt-aes-gcm', sealed })
    } catch (error) {
      const dump = `${String(error)} ${JSON.stringify(error)} ${(error as Error).stack ?? ''}`
      expect(dump).not.toContain(SCRYPT_SECRET)
      expect(dump).not.toContain(sealed)
      expect(dump).not.toContain('segredo-que-nao-pode-vazar')
    }
  })

  test('createCryptography expõe secrets ao lado de tokens', async () => {
    const crypto = createCryptography({
      secrets: { legacy: { scryptAesGcm: { secret: SCRYPT_SECRET, salt: SCRYPT_SALT } } },
    })
    expect(text(crypto.secrets.openLegacy({ format: 'scrypt-aes-gcm', sealed: legacyComandadaEncrypt('ok') }))).toBe(
      'ok',
    )
    await expect(crypto.tokens.verify('x')).rejects.toBeInstanceOf(CryptographyConfigurationError)
  })
})
