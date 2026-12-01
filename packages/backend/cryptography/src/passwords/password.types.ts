/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

/**
 * Custo do argon2id. O padrão é o do `Bun.password` (64 MiB, 2 passagens), que é o que a api-ada já
 * grava; o piso é o mínimo da OWASP (19 MiB, 2 passagens).
 */
export type PasswordsConfig = {
  /** KiB. Padrão 65536, mínimo 19456. */
  readonly memoryCost?: number
  /** Passagens. Padrão 2, mínimo 2. */
  readonly timeCost?: number
}

export type PasswordVerifyInput = {
  readonly hash: string
  readonly password: string
}

/**
 * `needsRehash` é verdadeiro quando a senha confere mas o hash é mais fraco que a configuração (custo
 * menor ou bcrypt): o host regrava com `hash` no mesmo login. Hash mais forte que a configuração nunca
 * é rebaixado.
 */
export type PasswordVerification = { readonly valid: true; readonly needsRehash: boolean } | { readonly valid: false }

export type Passwords = {
  readonly hash: (password: string) => Promise<string>
  readonly verify: (input: PasswordVerifyInput) => Promise<PasswordVerification>
}
