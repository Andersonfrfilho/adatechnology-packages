import { createHash } from 'node:crypto'
import type { FiscalResult } from '../types'
import { NFSE_NACIONAL_DPS_ALREADY_ISSUED_CODE } from './NfseNacionalConstants'

const DPS_NUMBER_MODULUS = 10n ** 15n

/**
 * Número da DPS (`nDPS`, 15 dígitos) derivado de uma semente estável — tipicamente a chave de
 * idempotência da tentativa. A mesma semente dá o mesmo número, então o reenvio é reconhecido como
 * duplicata pela API em vez de emitir outra nota. Sai como texto: `numeroDps` aceita `string | number`.
 */
export function deriveNfseNacionalDpsNumber(seed: string): string {
  const digest = createHash('sha256').update(seed).digest('hex').slice(0, 12)
  return String((BigInt(`0x${digest}`) % (DPS_NUMBER_MODULUS - 1n)) + 1n)
}

/**
 * Falha em que a nota pode ter nascido: sem corpo de erro da API (HTTP 5xx, rede), `E0014` (DPS já
 * convertida em NFS-e) ou mensagem de duplicidade da DPS, que é o reenvio de uma tentativa que talvez
 * já tenha emitido. Quem chama deve reconciliar (consultar e adotar a nota), nunca renumerar nem tratar
 * como recusa definitiva.
 */
export function isAmbiguousNfseNacionalFailure(result: FiscalResult): boolean {
  const code = result.errorCode ?? ''
  if (code === '' || /^HTTP_5/u.test(code) || code === NFSE_NACIONAL_DPS_ALREADY_ISSUED_CODE) return true
  return /duplic/iu.test(result.errorMessage ?? '')
}
