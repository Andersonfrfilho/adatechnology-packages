/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { importPKCS8, importSPKI } from 'jose'
import { CryptographyConfigurationError } from '../cryptography.error'
import type { AsymmetricTokenAlgorithm } from './token.types'

/** HS256 com menos de 32 bytes é adivinhável; a convivência não é desculpa para aceitar. */
const MINIMUM_SECRET_BYTES = 32

export type ImportedKey = CryptoKey | Uint8Array

export async function importPrivateSigningKey(privateKey: string): Promise<CryptoKey> {
  try {
    return await importPKCS8(toPem(privateKey, 'PRIVATE KEY'), 'EdDSA')
  } catch {
    throw new CryptographyConfigurationError('signing private key is not an Ed25519 PKCS#8 key')
  }
}

export async function importPublicVerificationKey(
  publicKey: string,
  algorithm: AsymmetricTokenAlgorithm,
): Promise<CryptoKey> {
  try {
    return await importSPKI(toPem(publicKey, 'PUBLIC KEY'), algorithm)
  } catch {
    throw new CryptographyConfigurationError(`verification public key is not a ${algorithm} SPKI key`)
  }
}

export function encodeSecret(secret: string): Uint8Array {
  const encoded = new TextEncoder().encode(secret)
  if (encoded.byteLength < MINIMUM_SECRET_BYTES) {
    throw new CryptographyConfigurationError(`HS256 secret must have at least ${MINIMUM_SECRET_BYTES} bytes`)
  }
  return encoded
}

/** Aceita PEM ou o DER em base64 numa linha só (o que cabe numa variável de ambiente). */
function toPem(value: string, label: 'PRIVATE KEY' | 'PUBLIC KEY'): string {
  const trimmed = value.trim()
  if (trimmed.startsWith('-----BEGIN')) return trimmed
  const body =
    trimmed
      .replace(/\s+/g, '')
      .match(/.{1,64}/g)
      ?.join('\n') ?? ''
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----`
}

export type GeneratedTokenKeyPair = {
  /** PKCS#8 DER em base64: vai para `TOKEN_SIGNING_PRIVATE_KEY` de quem emite. */
  readonly privateKey: string
  /** SPKI DER em base64: vai para quem só valida. */
  readonly publicKey: string
}

/** Gera um par Ed25519 no formato que a configuração aceita. */
export async function generateTokenKeyPair(): Promise<GeneratedTokenKeyPair> {
  const generated = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])
  if (!('privateKey' in generated)) throw new CryptographyConfigurationError('Ed25519 key pair generation failed')
  const [privateKey, publicKey] = await Promise.all([
    crypto.subtle.exportKey('pkcs8', generated.privateKey),
    crypto.subtle.exportKey('spki', generated.publicKey),
  ])
  return {
    privateKey: Buffer.from(privateKey).toString('base64'),
    publicKey: Buffer.from(publicKey).toString('base64'),
  }
}
