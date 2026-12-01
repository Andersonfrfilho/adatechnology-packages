/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { CryptographyConfigurationError, CryptographyInputError } from '../cryptography.error'
import type { PasswordVerification, Passwords, PasswordsConfig, PasswordVerifyInput } from './password.types'

const DEFAULT_MEMORY_COST = 65_536
const DEFAULT_TIME_COST = 2
const MIN_MEMORY_COST = 19_456
const MIN_TIME_COST = 2
const MAX_MEMORY_COST = 1_048_576
const MAX_TIME_COST = 10
/** Teto contra senha gigante usada para gastar CPU do servidor. */
const MAX_PASSWORD_LENGTH = 1_024
const ARGON2ID_PARAMS = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/
const BCRYPT_PREFIX = /^\$2[aby]\$/

type Cost = { readonly memoryCost: number; readonly timeCost: number }

type BunPassword = {
  readonly hash: (password: string, options: Cost & { readonly algorithm: 'argon2id' }) => Promise<string>
  readonly verify: (password: string, hash: string) => Promise<boolean>
}

/** O pacote roda em Bun; fora dele, `passwords` falha na criação, e não no primeiro login. */
function requireBunPassword(): BunPassword {
  const runtime = (globalThis as { Bun?: { password?: BunPassword } }).Bun
  if (runtime?.password === undefined) {
    throw new CryptographyConfigurationError('passwords needs the Bun runtime (Bun.password)')
  }
  return runtime.password
}

function resolveCost(config: PasswordsConfig): Cost {
  const memoryCost = config.memoryCost ?? DEFAULT_MEMORY_COST
  const timeCost = config.timeCost ?? DEFAULT_TIME_COST
  if (!Number.isInteger(memoryCost) || memoryCost < MIN_MEMORY_COST || memoryCost > MAX_MEMORY_COST) {
    throw new CryptographyConfigurationError('passwords.memoryCost must be an integer between 19456 and 1048576')
  }
  if (!Number.isInteger(timeCost) || timeCost < MIN_TIME_COST || timeCost > MAX_TIME_COST) {
    throw new CryptographyConfigurationError('passwords.timeCost must be an integer between 2 and 10')
  }
  return { memoryCost, timeCost }
}

function assertPassword(password: string): void {
  if (typeof password !== 'string' || password.length === 0) throw new CryptographyInputError('password_empty')
  if (password.length > MAX_PASSWORD_LENGTH) throw new CryptographyInputError('password_too_long')
}

/** bcrypt, argon2i/argon2d e qualquer argon2id sem parâmetros legíveis caem fora da regex: pedem rehash. */
function isWeakerThan(hash: string, cost: Cost): boolean {
  const params = ARGON2ID_PARAMS.exec(hash)
  if (params === null) return true
  return Number(params[1]) < cost.memoryCost || Number(params[2]) < cost.timeCost
}

function isSupportedHash(hash: string): boolean {
  return ARGON2ID_PARAMS.test(hash) || /^\$argon2(i|d)\$/.test(hash) || BCRYPT_PREFIX.test(hash)
}

/**
 * Senhas com argon2id (`Bun.password`). Verifica também argon2i/argon2d e bcrypt antigos, sempre
 * pedindo rehash para eles. Hash em formato desconhecido ou corrompido é `valid: false`, nunca exceção,
 * para o login não virar 500 por causa de uma linha ruim.
 */
export function createPasswords(config: PasswordsConfig = {}): Passwords {
  const cost = resolveCost(config)
  const bunPassword = requireBunPassword()
  return {
    hash: async (password) => {
      assertPassword(password)
      return bunPassword.hash(password, { algorithm: 'argon2id', ...cost })
    },
    verify: async (input: PasswordVerifyInput): Promise<PasswordVerification> => {
      assertPassword(input.password)
      if (typeof input.hash !== 'string' || !isSupportedHash(input.hash)) return { valid: false }
      let valid: boolean
      try {
        valid = await bunPassword.verify(input.password, input.hash)
      } catch {
        return { valid: false }
      }
      return valid ? { valid: true, needsRehash: isWeakerThan(input.hash, cost) } : { valid: false }
    },
  }
}
