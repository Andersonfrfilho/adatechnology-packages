/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Banco Central do Brasil, PTAX (OData `CotacaoMoedaPeriodo`), taxa de venda. Só serve base BRL.
 * Fim de semana e feriado não têm cotação: olha-se uma janela de dias para trás e vale a mais recente.
 */

import { z } from 'zod'

import type { ExchangeRate, ExchangeRateProviderPort, FetchRateParams } from '@adatechnology/exchange-rates-contracts'

export const BCB_PTAX_SOURCE = 'bcb-ptax'
export const BCB_PTAX_BASE_URL = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata'
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000

// Resposta externa é entrada não confiável.
const bcbResponseSchema = z.object({
  value: z.array(z.object({ cotacaoVenda: z.number().positive().finite(), dataHoraCotacao: z.string().min(10) })),
})

export type BcbPtaxProviderOptions = {
  readonly fetch?: typeof fetch
  readonly baseUrl?: string
  readonly lookbackDays?: number
  readonly timeoutMilliseconds?: number
}

// O BCB espera MM-DD-YYYY.
function formatBcbDate(date: Date): string {
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${month}-${day}-${date.getUTCFullYear()}`
}

export function buildBcbPtaxUrl(params: {
  readonly baseUrl: string
  readonly currency: string
  readonly from: Date
  readonly to: Date
}): string {
  const function_ = 'CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)'
  const query = `@moeda='${params.currency}'&@dataInicial='${formatBcbDate(params.from)}'&@dataFinalCotacao='${formatBcbDate(params.to)}'`
  return `${params.baseUrl}/${function_}?${query}&$orderby=dataHoraCotacao%20desc&$top=20&$select=cotacaoVenda,dataHoraCotacao&$format=json`
}

/** The newest quotation of the window (a day has several bulletins; the latest one is the closing). */
export function parseBcbPtaxResponse(payload: unknown): ExchangeRate | undefined {
  const parsed = bcbResponseSchema.safeParse(payload)
  if (!parsed.success) throw new Error('BCB PTAX: unexpected response shape')
  const [latest] = [...parsed.data.value].sort((a, b) => b.dataHoraCotacao.localeCompare(a.dataHoraCotacao))
  return latest === undefined
    ? undefined
    : { rate: latest.cotacaoVenda, date: latest.dataHoraCotacao.slice(0, 10), source: BCB_PTAX_SOURCE }
}

export function createBcbPtaxProvider(options: BcbPtaxProviderOptions = {}): ExchangeRateProviderPort {
  const fetchImpl = options.fetch ?? fetch
  const baseUrl = options.baseUrl ?? BCB_PTAX_BASE_URL
  const lookbackDays = options.lookbackDays ?? 7
  const timeoutMilliseconds = options.timeoutMilliseconds ?? 8000
  return {
    name: BCB_PTAX_SOURCE,
    async fetchRate({ base, currency, now }: FetchRateParams): Promise<ExchangeRate | undefined> {
      if (base !== 'BRL') return undefined
      const from = new Date(now.getTime() - lookbackDays * DAY_MILLISECONDS)
      const response = await fetchImpl(buildBcbPtaxUrl({ baseUrl, currency, from, to: now }), {
        signal: AbortSignal.timeout(timeoutMilliseconds),
      })
      if (!response.ok) throw new Error(`BCB PTAX: HTTP ${response.status}`)
      return parseBcbPtaxResponse(await response.json())
    },
  }
}
