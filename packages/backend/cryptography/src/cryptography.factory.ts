/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { CryptographyConfigurationError } from './cryptography.error'
import { createPasswords } from './passwords/passwords.factory'
import type { Passwords, PasswordsConfig } from './passwords/password.types'
import { createSecrets } from './secrets/secrets.factory'
import type { Secrets, SecretsConfig } from './secrets/secret.types'
import { createTokenSigner } from './tokens/token-signer.factory'
import { createTokenVerifier } from './tokens/token-verifier.factory'
import type { TokenSigner, TokenSigningConfig, TokenVerificationConfig, TokenVerifier } from './tokens/token.types'

export type CryptographyConfig = {
  readonly tokens?: {
    /** Só quem emite token configura. */
    readonly sign?: TokenSigningConfig
    readonly verify?: TokenVerificationConfig
  }
  readonly secrets?: SecretsConfig
  readonly passwords?: PasswordsConfig
}

export type Cryptography = {
  readonly tokens: TokenSigner & TokenVerifier
  readonly secrets: Secrets
  readonly passwords: Passwords
}

/**
 * Ponto único de configuração. Cada capacidade é opcional: chamar uma que não foi configurada é erro
 * de configuração, não "inválido".
 */
export function createCryptography(config: CryptographyConfig): Cryptography {
  const signer = config.tokens?.sign === undefined ? undefined : createTokenSigner(config.tokens.sign)
  const verifier = config.tokens?.verify === undefined ? undefined : createTokenVerifier(config.tokens.verify)
  const secrets = createSecrets(config.secrets ?? {})
  const passwords = createPasswords(config.passwords ?? {})
  return {
    passwords,
    secrets,
    tokens: {
      sign: async (input) => {
        if (signer === undefined) throw new CryptographyConfigurationError('tokens.sign is not configured')
        return signer.sign(input)
      },
      verify: async (token) => {
        if (verifier === undefined) throw new CryptographyConfigurationError('tokens.verify is not configured')
        return verifier.verify(token)
      },
    },
  }
}
