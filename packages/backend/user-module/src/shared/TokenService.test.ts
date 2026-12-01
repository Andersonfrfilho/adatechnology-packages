/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * A migração HS256 → EdDSA do access token, passo a passo (ver `AccessTokenConfig`).
 */
import { describe, expect, it } from 'bun:test'
import { generateKeyPairSync } from 'node:crypto'
import type { UserProfile } from '@adatechnology/user-contracts'
import { decodeProtectedHeader, SignJWT } from 'jose'

import { publicKeyFromPrivateKey, TokenService } from './TokenService'

/** Par Ed25519 no formato das variáveis (PKCS#8 e SPKI em DER base64). */
function generateTokenKeyPair(): { readonly privateKey: string; readonly publicKey: string } {
  const pair = generateKeyPairSync('ed25519')
  return {
    privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
    publicKey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  }
}

const SECRET = 'segredo-hs256-de-teste-com-32-bytes!!'
const scope = { issuer: 'api-ada', audience: 'painel' } as const
const profile = { id: 'u-1', email: 'ana@example.com', role: 'admin', companyId: 'c-1' } as UserProfile
const current = { keyId: 'tok-2026-12', ...generateTokenKeyPair() }
const previous = { keyId: 'tok-2026-06', ...generateTokenKeyPair() }

const step0 = new TokenService({ secret: SECRET, ...scope })
const step1 = new TokenService({
  secret: SECRET,
  verificationKeys: [{ keyId: current.keyId, publicKey: current.publicKey }],
  ...scope,
})
const step2 = new TokenService({
  secret: SECRET,
  signingKey: { keyId: current.keyId, privateKey: current.privateKey },
  ...scope,
})
const step3 = new TokenService({ signingKey: { keyId: current.keyId, privateKey: current.privateKey }, ...scope })

const expected = { sub: 'u-1', email: 'ana@example.com', role: 'admin', companyId: 'c-1' }

describe('TokenService: migração HS256 → EdDSA', () => {
  it('sem chave nova o token continua o HS256 de sempre, sem kid', async () => {
    const { accessToken } = await step0.sign(profile)
    expect(decodeProtectedHeader(accessToken)).toEqual({ alg: 'HS256' })
    expect(await step0.verify(accessToken)).toEqual(expected)
  })

  it('passo 1: ainda emite HS256 e já aceita o EdDSA da chave nova', async () => {
    const hs = (await step1.sign(profile)).accessToken
    expect(decodeProtectedHeader(hs).alg).toBe('HS256')
    expect(await step1.verify(hs)).toEqual(expected)
    const ed = (await step2.sign(profile)).accessToken
    expect(await step1.verify(ed)).toEqual(expected)
  })

  it('passo 2: emite EdDSA com kid e ainda aceita o HS256 de antes', async () => {
    const ed = (await step2.sign(profile)).accessToken
    expect(decodeProtectedHeader(ed)).toMatchObject({ alg: 'EdDSA', kid: current.keyId })
    expect(await step2.verify(ed)).toEqual(expected)
    expect(await step2.verify((await step0.sign(profile)).accessToken)).toEqual(expected)
  })

  it('passo 3: sem secret o HS256 é recusado e o EdDSA segue valendo', async () => {
    expect(await step3.verify((await step0.sign(profile)).accessToken)).toBeUndefined()
    expect(await step3.verify((await step2.sign(profile)).accessToken)).toEqual(expected)
  })

  it('um servidor ainda no passo 0 recusa o EdDSA (por isso o passo 1 vem antes)', async () => {
    expect(await step0.verify((await step2.sign(profile)).accessToken)).toBeUndefined()
  })

  it('rotação: a chave anterior em verificationKeys continua valendo', async () => {
    const old = new TokenService({ signingKey: { keyId: previous.keyId, privateKey: previous.privateKey }, ...scope })
    const rotated = new TokenService({
      signingKey: { keyId: current.keyId, privateKey: current.privateKey },
      verificationKeys: [{ keyId: previous.keyId, publicKey: previous.publicKey }],
      ...scope,
    })
    expect(await rotated.verify((await old.sign(profile)).accessToken)).toEqual(expected)
    expect(await step3.verify((await old.sign(profile)).accessToken)).toBeUndefined()
  })
})

describe('TokenService: recusas', () => {
  it('EdDSA assinado por outra chave com o mesmo kid', async () => {
    const intruder = generateTokenKeyPair()
    const forged = new TokenService({ signingKey: { keyId: current.keyId, privateKey: intruder.privateKey }, ...scope })
    expect(await step3.verify((await forged.sign(profile)).accessToken)).toBeUndefined()
  })

  it('aud e iss de outra instância', async () => {
    const other = new TokenService({
      signingKey: { keyId: current.keyId, privateKey: current.privateKey },
      issuer: 'api-ada',
      audience: 'outra',
    })
    expect(await step3.verify((await other.sign(profile)).accessToken)).toBeUndefined()
  })

  it('HS256 assinado com a chave pública como segredo (confusão de algoritmo)', async () => {
    const confused = await new SignJWT({ email: 'x@y.z', role: 'admin' })
      .setProtectedHeader({ alg: 'HS256', kid: current.keyId })
      .setSubject('u-1')
      .setIssuer(scope.issuer)
      .setAudience(scope.audience)
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode(current.publicKey))
    expect(await step3.verify(confused)).toBeUndefined()
    expect(await step2.verify(confused)).toBeUndefined()
  })

  it('alg none e lixo', async () => {
    const none = `${Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: 'u-1', email: 'a', role: 'admin' }),
    ).toString('base64url')}.`
    for (const token of [none, 'lixo', '']) expect(await step2.verify(token)).toBeUndefined()
  })

  it('claims faltando são recusadas também no EdDSA', async () => {
    const partial = await new TokenService({
      signingKey: { keyId: current.keyId, privateKey: current.privateKey },
      ...scope,
    }).sign({
      ...profile,
      email: undefined as unknown as string,
    })
    expect(await step3.verify(partial.accessToken)).toBeUndefined()
  })
})

describe('TokenService: configuração', () => {
  it('sem secret e sem signingKey não sobe', () => {
    expect(() => new TokenService({ ...scope })).toThrow()
  })

  it('a pública sai da privada em DER base64 e em PEM', () => {
    expect(publicKeyFromPrivateKey(current.privateKey)).toBe(current.publicKey)
    const pair = generateKeyPairSync('ed25519')
    const pem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
    expect(publicKeyFromPrivateKey(pem)).toBe(pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'))
  })
})

/** ML-DSA só existe no Bun 1.4+ e no Node 24.7+; no Bun 1.3 estes testes ficam de fora. */
function hasMlDsa(): boolean {
  try {
    generateKeyPairSync('ml-dsa-65' as 'ed25519')
    return true
  } catch {
    return false
  }
}

function generatePair(type: string): { readonly privateKey: string; readonly publicKey: string } {
  const pair = generateKeyPairSync(type as 'ed25519')
  return {
    privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
    publicKey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  }
}

describe.if(hasMlDsa())('TokenService: ML-DSA (algoritmo pela chave)', () => {
  // O corpo do describe roda na coleta mesmo quando pulado: a chave nasce no primeiro teste.
  let generated: { readonly keyId: string; readonly privateKey: string; readonly publicKey: string } | undefined
  const pq = () => (generated ??= { keyId: 'pq-2026-12', ...generatePair('ml-dsa-65') })

  it('chave ML-DSA-65 emite ML-DSA-65 com kid', async () => {
    const service = new TokenService({
      signingKey: { keyId: pq().keyId, privateKey: pq().privateKey },
      ...scope,
    })
    const { accessToken } = await service.sign(profile)
    expect(decodeProtectedHeader(accessToken)).toMatchObject({ alg: 'ML-DSA-65', kid: pq().keyId })
    expect(await service.verify(accessToken)).toEqual(expected)
  })

  it('EdDSA → ML-DSA é uma rotação: o EdDSA de antes e o HS256 seguem aceitos', async () => {
    const rotated = new TokenService({
      secret: SECRET,
      signingKey: { keyId: pq().keyId, privateKey: pq().privateKey },
      verificationKeys: [{ keyId: current.keyId, publicKey: current.publicKey }],
      ...scope,
    })
    expect(await rotated.verify((await step2.sign(profile)).accessToken)).toEqual(expected)
    expect(await rotated.verify((await step0.sign(profile)).accessToken)).toEqual(expected)
    expect(decodeProtectedHeader((await rotated.sign(profile)).accessToken).alg).toBe('ML-DSA-65')
  })

  it('um servidor só com EdDSA recusa o ML-DSA', async () => {
    const service = new TokenService({
      signingKey: { keyId: pq().keyId, privateKey: pq().privateKey },
      ...scope,
    })
    expect(await step3.verify((await service.sign(profile)).accessToken)).toBeUndefined()
  })

  it('ML-DSA assinado por outra chave com o mesmo kid é recusado', async () => {
    const intruder = { keyId: pq().keyId, ...generatePair('ml-dsa-65') }
    const legit = new TokenService({
      signingKey: { keyId: pq().keyId, privateKey: pq().privateKey },
      ...scope,
    })
    const forged = new TokenService({
      signingKey: { keyId: intruder.keyId, privateKey: intruder.privateKey },
      ...scope,
    })
    expect(await legit.verify((await forged.sign(profile)).accessToken)).toBeUndefined()
  })
})

describe('TokenService: chave que não é Ed25519 nem ML-DSA', () => {
  it('P-256 é recusada na configuração, sem adivinhar algoritmo', () => {
    const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    const privateKey = pair.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64')
    expect(() => new TokenService({ signingKey: { keyId: 'ec', privateKey }, ...scope })).toThrow(/Ed25519 or ML-DSA/)
  })
})
