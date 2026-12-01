/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { importPKCS8, importSPKI } from 'jose'
import { CryptographyConfigurationError } from '../cryptography.error'
import { ML_DSA_TOKEN_ALGORITHMS, type AsymmetricTokenAlgorithm, type MlDsaTokenAlgorithm } from './token.types'

/** HS256 com menos de 32 bytes é adivinhável; a convivência não é desculpa para aceitar. */
const MINIMUM_SECRET_BYTES = 32

export type ImportedKey = CryptoKey | Uint8Array

export function isMlDsaAlgorithm(algorithm: string): algorithm is MlDsaTokenAlgorithm {
  return (ML_DSA_TOKEN_ALGORITHMS as readonly string[]).includes(algorithm)
}

const runtimeSupport = new Map<MlDsaTokenAlgorithm, Promise<boolean>>()

/**
 * O runtime tem a ML-DSA no WebCrypto? Bun 1.3 e Node 22 não têm; Bun 1.4 e Node 24.7 têm. A
 * resposta fica guardada: a pergunta custa gerar um par.
 */
export function isTokenAlgorithmAvailable(algorithm: MlDsaTokenAlgorithm): Promise<boolean> {
  let support = runtimeSupport.get(algorithm)
  if (support === undefined) {
    support = crypto.subtle
      .generateKey({ name: algorithm } as unknown as AlgorithmIdentifier, false, ['sign', 'verify'])
      .then(
        () => true,
        () => false,
      )
    runtimeSupport.set(algorithm, support)
  }
  return support
}

async function assertAvailable(algorithm: AsymmetricTokenAlgorithm): Promise<void> {
  if (isMlDsaAlgorithm(algorithm) && !(await isTokenAlgorithmAvailable(algorithm))) {
    throw new CryptographyConfigurationError(
      `${algorithm} is not available in this runtime (needs Bun 1.4+ or Node 24.7+)`,
    )
  }
}

export async function importPrivateSigningKey(
  privateKey: string,
  algorithm: 'EdDSA' | MlDsaTokenAlgorithm = 'EdDSA',
): Promise<CryptoKey> {
  await assertAvailable(algorithm)
  try {
    return await importPKCS8(toPem(privateKey, 'PRIVATE KEY'), algorithm)
  } catch {
    const kind = algorithm === 'EdDSA' ? 'an Ed25519' : `a ${algorithm}`
    throw new CryptographyConfigurationError(`signing private key is not ${kind} PKCS#8 key`)
  }
}

export async function importPublicVerificationKey(
  publicKey: string,
  algorithm: AsymmetricTokenAlgorithm,
): Promise<CryptoKey> {
  await assertAvailable(algorithm)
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

/** Gera um par (Ed25519 por padrão, ou ML-DSA) no formato que a configuração aceita. */
export async function generateTokenKeyPair(
  options: { readonly algorithm?: 'EdDSA' | MlDsaTokenAlgorithm } = {},
): Promise<GeneratedTokenKeyPair> {
  const algorithm = options.algorithm ?? 'EdDSA'
  await assertAvailable(algorithm)
  const parameters = (algorithm === 'EdDSA' ? 'Ed25519' : { name: algorithm }) as AlgorithmIdentifier
  const generated = await crypto.subtle.generateKey(parameters, true, ['sign', 'verify'])
  if (!('privateKey' in generated)) throw new CryptographyConfigurationError(`${algorithm} key pair generation failed`)
  const [privateKey, publicKey] = await Promise.all([
    crypto.subtle.exportKey('pkcs8', generated.privateKey),
    crypto.subtle.exportKey('spki', generated.publicKey),
  ])
  return {
    privateKey: Buffer.from(privateKey).toString('base64'),
    publicKey: Buffer.from(publicKey).toString('base64'),
  }
}
