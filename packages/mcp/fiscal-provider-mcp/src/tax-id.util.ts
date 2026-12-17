/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Validação de CPF/CNPJ. O CNPJ usa `isCnpjValid` do SDK (inclui o CNPJ alfanumérico); o SDK não exporta
 * validador de CPF, então o dígito verificador do CPF é calculado aqui.
 */

import { formatCnpjForDisplay, isCnpjValid, normalizeTaxId } from '@adatechnology/fiscal-provider'

export type TaxIdValidation = {
  readonly kind: 'cpf' | 'cnpj' | 'desconhecido'
  readonly valid: boolean
  readonly normalized: string
  readonly formatted?: string
  /** O `tomador.documento` do SDK só aceita dígitos (ele remove tudo que não é dígito antes de contar). */
  readonly acceptedAsNfseNacionalTomador: boolean
  readonly reason?: string
}

function cpfCheckDigit(digits: string, length: number): number {
  let sum = 0
  for (let index = 0; index < length; index++) sum += Number(digits[index]) * (length + 1 - index)
  const remainder = (sum * 10) % 11
  return remainder === 10 ? 0 : remainder
}

export function isCpfValid(value: string): boolean {
  const digits = value.replace(/[.\-\s]/g, '')
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false
  return cpfCheckDigit(digits, 9) === Number(digits[9]) && cpfCheckDigit(digits, 10) === Number(digits[10])
}

export function validateTaxId(value: string): TaxIdValidation {
  const normalized = normalizeTaxId(value.trim().replace(/[\s]/g, ''))
  const bare = normalized.replace(/[.\-/]/g, '')

  if (bare.length === 11) {
    const valid = isCpfValid(bare)
    return {
      kind: 'cpf',
      valid,
      normalized: bare,
      ...(valid ? { formatted: `${bare.slice(0, 3)}.${bare.slice(3, 6)}.${bare.slice(6, 9)}-${bare.slice(9)}` } : {}),
      acceptedAsNfseNacionalTomador: valid && /^\d{11}$/.test(bare),
      ...(valid
        ? {}
        : { reason: 'CPF com dígito verificador inválido, caracteres não numéricos ou dígitos repetidos' }),
    }
  }

  if (bare.length === 14) {
    const valid = isCnpjValid(bare)
    return {
      kind: 'cnpj',
      valid,
      normalized: bare,
      ...(valid ? { formatted: formatCnpjForDisplay(bare) } : {}),
      acceptedAsNfseNacionalTomador: valid && /^\d{14}$/.test(bare),
      ...(valid
        ? {}
        : { reason: 'CNPJ com dígito verificador inválido ou formato fora de 12 alfanuméricos + 2 dígitos' }),
    }
  }

  return {
    kind: 'desconhecido',
    valid: false,
    normalized: bare,
    acceptedAsNfseNacionalTomador: false,
    reason: `Documento com ${bare.length} caracteres: CPF tem 11 e CNPJ tem 14`,
  }
}
