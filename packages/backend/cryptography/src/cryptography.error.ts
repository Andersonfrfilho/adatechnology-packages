/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Nenhum erro carrega chave, segredo, token ou claim: só o motivo, para o host decidir o que logar.
 */

export class CryptographyConfigurationError extends Error {
  readonly reason: string

  constructor(reason: string) {
    super(`Invalid cryptography configuration: ${reason}`)
    this.name = 'CryptographyConfigurationError'
    this.reason = reason
  }
}

export class CryptographyInputError extends Error {
  readonly reason: string

  constructor(reason: string) {
    super(`Invalid cryptography input: ${reason}`)
    this.name = 'CryptographyInputError'
    this.reason = reason
  }
}
