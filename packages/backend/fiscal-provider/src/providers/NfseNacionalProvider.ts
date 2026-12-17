import { gunzipSync, gzipSync } from 'node:zlib'
import type { FiscalProvider } from '../FiscalProvider.interface'
import type {
  CancelFiscalParams,
  EmitFiscalParams,
  FiscalResult,
  NfseNacionalConfig,
  TestConnectionParams,
  TestConnectionResult,
} from '../types'
import { FiscalError, FiscalValidationError } from '../errors/FiscalError'
import { sefazFetch } from '../sefaz/SefazHttpClient'
import type { CertificateData } from '../sefaz/SefazXmlSigner'
import {
  NFSE_NACIONAL_ACCESS_KEY_PATTERN,
  NFSE_NACIONAL_BASE_URL,
  NFSE_NACIONAL_CANCEL_EVENT_CODE,
  NFSE_NACIONAL_DEFAULT_TIMEOUT_MS,
} from '../nfse-nacional/NfseNacionalConstants'
import { buildDps } from '../nfse-nacional/NfseNacionalDpsBuilder'
import { buildCancelEvent, type NfseNacionalCancelMotive } from '../nfse-nacional/NfseNacionalEventBuilder'
import {
  loadNfseNacionalCertificate,
  signNfseNacionalXml,
  type NfseNacionalCertificate,
} from '../nfse-nacional/NfseNacionalSigner'

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>'
const PROVIDER_LABEL = 'NFS-e Nacional'

/** Transporte injetável (testes e proxies). O padrão fala mTLS com o certificado A1 do prestador. */
export type NfseNacionalTransport = (
  url: string,
  init: { readonly method: 'GET' | 'HEAD' | 'POST'; readonly headers: Record<string, string>; readonly body?: string },
  certificate: CertificateData,
  timeoutMs: number,
) => Promise<Response>

export type NfseNacionalProviderOptions = {
  readonly transport?: NfseNacionalTransport
  readonly clock?: () => Date
}

const AUTHORIZED_STATUS_CODE = '100'

/**
 * Resultado da consulta de uma NFS-e pela chave de acesso. `cancelled` vence `authorized`: o XML da
 * nota continua com `cStat` 100 depois do cancelamento, é o evento 101101 que a marca.
 */
export type NfseNacionalConsultResult =
  | {
      readonly status: 'authorized' | 'cancelled'
      readonly chaveAcesso: string
      readonly numeroDocumento: string
      /** Instante do processamento (`dhProc`) em ISO 8601 UTC. */
      readonly autorizadaEm: string
      /** `vServ`, ou `vLiq` quando o XML não traz o primeiro. */
      readonly valorServico?: string
      readonly xmlAutorizado: string
    }
  | { readonly status: 'not_found' }
  /** A chave não tem 50 caracteres `[0-9A-Z]` (não chama a rede). */
  | { readonly status: 'invalid_key' }
  /** A API respondeu 200 com um XML que não prova a autorização. */
  | { readonly status: 'malformed' }
  /** Status HTTP inesperado: ambíguo, quem chama tenta de novo depois. */
  | { readonly status: 'error'; readonly httpStatus: number }

type ApiError = { readonly code: string; readonly message: string }

export class NfseNacionalProvider implements FiscalProvider {
  readonly #transport: NfseNacionalTransport
  readonly #clock: () => Date

  constructor(options: NfseNacionalProviderOptions = {}) {
    this.#transport =
      options.transport ??
      ((url, init, certificate, timeoutMs) =>
        // A Sefin Nacional usa cadeia pública (AC SERPRO → GlobalSign Root R46): valida o servidor.
        sefazFetch(url, { ...init, rejectUnauthorized: true }, certificate, timeoutMs, PROVIDER_LABEL))
    this.#clock = options.clock ?? (() => new Date())
  }

  async emit(params: EmitFiscalParams): Promise<FiscalResult> {
    const config = params.config as NfseNacionalConfig
    const data = params.nfseNacionalData
    if (data === undefined) {
      return failure('MISSING_NFSE_NACIONAL_DATA', 'nfseNacionalData é obrigatório para emitir NFS-e Nacional')
    }

    let dps
    try {
      dps = buildDps(config, data, this.#clock())
    } catch (error) {
      if (error instanceof FiscalValidationError) return failure(error.code, error.message, error.rawResponse)
      throw error
    }
    const certificate = loadNfseNacionalCertificate(config.certificadoBase64, config.certificadoSenha)
    const signed = `${XML_DECLARATION}${signNfseNacionalXml(dps.xml, 'infDPS', certificate)}`

    const response = await this.#post(config, certificate, '/nfse', {
      dpsXmlGZipB64: gzipSync(Buffer.from(signed, 'utf8')).toString('base64'),
    })
    const body = parseJson(response.text)

    if (response.status < 200 || response.status >= 300 || typeof body?.nfseXmlGZipB64 !== 'string') {
      const errors = readErrors(body)
      return {
        success: false,
        errorCode: errors[0]?.code ?? `HTTP_${response.status}`,
        errorMessage:
          errors.length > 0 ? errors.map((e) => `[${e.code}] ${e.message}`).join('; ') : truncate(response.text),
        rawResponse: body ?? response.text,
      }
    }

    const xmlAutorizado = decodeGzipBase64(body.nfseXmlGZipB64)
    const numero = /<nNFSe>(\d+)<\/nNFSe>/.exec(xmlAutorizado)?.[1]
    return {
      success: true,
      chaveAcesso: typeof body.chaveAcesso === 'string' ? body.chaveAcesso : undefined,
      numeroDocumento: numero === undefined ? undefined : Number(numero),
      serie: dps.serie,
      xmlAutorizado,
      rawResponse: { ...body, nfseXmlGZipB64: undefined, idDps: body.idDps ?? dps.id },
    }
  }

  async cancel(params: CancelFiscalParams): Promise<FiscalResult> {
    const config = params.config as NfseNacionalConfig
    let event
    try {
      event = buildCancelEvent(
        config,
        {
          chaveAcesso: params.chaveAcesso,
          justificativa: params.justificativa,
          motivo: mapCancelMotive(params.codigoCancelamento),
        },
        this.#clock(),
      )
    } catch (error) {
      if (error instanceof FiscalValidationError) return failure(error.code, error.message, error.rawResponse)
      throw error
    }
    const certificate = loadNfseNacionalCertificate(config.certificadoBase64, config.certificadoSenha)
    const signed = `${XML_DECLARATION}${signNfseNacionalXml(event.xml, 'infPedReg', certificate)}`

    const response = await this.#post(config, certificate, `/nfse/${params.chaveAcesso}/eventos`, {
      pedidoRegistroEventoXmlGZipB64: gzipSync(Buffer.from(signed, 'utf8')).toString('base64'),
    })
    const body = parseJson(response.text)
    if (response.status < 200 || response.status >= 300) {
      const errors = readErrors(body)
      return {
        success: false,
        errorCode: errors[0]?.code ?? `HTTP_${response.status}`,
        errorMessage:
          errors.length > 0 ? errors.map((e) => `[${e.code}] ${e.message}`).join('; ') : truncate(response.text),
        rawResponse: body ?? response.text,
      }
    }
    const eventXml = typeof body?.eventoXmlGZipB64 === 'string' ? decodeGzipBase64(body.eventoXmlGZipB64) : undefined
    return {
      success: true,
      chaveAcesso: params.chaveAcesso,
      ...(eventXml === undefined ? {} : { xmlEvento: eventXml }),
      rawResponse: { ...body, eventoXmlGZipB64: undefined },
    }
  }

  /**
   * Consulta a nota pela chave de acesso e, se ela existe, pergunta pelo evento de cancelamento.
   * Falha de rede ou de TLS propaga como exceção, como no `emit`; resposta da API vira resultado.
   */
  async consult(params: {
    readonly config: NfseNacionalConfig
    readonly chaveAcesso: string
  }): Promise<NfseNacionalConsultResult> {
    const { config, chaveAcesso } = params
    if (!NFSE_NACIONAL_ACCESS_KEY_PATTERN.test(chaveAcesso)) return { status: 'invalid_key' }
    const certificate = loadNfseNacionalCertificate(config.certificadoBase64, config.certificadoSenha)

    const nfse = await this.#get(config, certificate, `/nfse/${chaveAcesso}`)
    if (nfse.status === 404) return { status: 'not_found' }
    if (nfse.status !== 200) return { httpStatus: nfse.status, status: 'error' }
    const encoded = parseJson(nfse.text)?.['nfseXmlGZipB64']
    const xml = typeof encoded === 'string' ? tryDecodeGzipBase64(encoded) : undefined
    if (xml === undefined) return { status: 'malformed' }

    const event = await this.#get(
      config,
      certificate,
      `/nfse/${chaveAcesso}/eventos/${NFSE_NACIONAL_CANCEL_EVENT_CODE}/1`,
    )
    if (event.status !== 200 && event.status !== 404) return { httpStatus: event.status, status: 'error' }
    const cancelled = event.status === 200 && hasEvents(parseJson(event.text))

    const numero = readTag(xml, 'nNFSe')
    const processedAt = readTag(xml, 'dhProc')
    const instant = processedAt === undefined ? undefined : new Date(processedAt)
    if (
      readTag(xml, 'cStat') !== AUTHORIZED_STATUS_CODE ||
      numero === undefined ||
      instant === undefined ||
      Number.isNaN(instant.getTime())
    ) {
      return { status: 'malformed' }
    }
    const valor = readTag(xml, 'vServ') ?? readTag(xml, 'vLiq')
    return {
      autorizadaEm: instant.toISOString(),
      chaveAcesso,
      numeroDocumento: numero,
      status: cancelled ? 'cancelled' : 'authorized',
      ...(valor === undefined ? {} : { valorServico: valor }),
      xmlAutorizado: xml,
    }
  }

  /** Confere o certificado (abre, validade, CNPJ) e a conexão mTLS com o Sistema Nacional. Não emite nada. */
  async testConnection(params: TestConnectionParams): Promise<TestConnectionResult> {
    const config = params.config as NfseNacionalConfig
    let certificate: NfseNacionalCertificate
    try {
      certificate = loadNfseNacionalCertificate(config.certificadoBase64, config.certificadoSenha)
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'Falha ao abrir o certificado' }
    }
    const now = this.#clock()
    if (now < certificate.validFrom || now > certificate.validTo) {
      return {
        ok: false,
        message: `Certificado fora da validade (${certificate.validFrom.toISOString()} a ${certificate.validTo.toISOString()})`,
      }
    }
    const cnpj = config.cnpj.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
    if (!certificate.commonName.toUpperCase().includes(cnpj)) {
      return { ok: false, message: 'O CNPJ do certificado não bate com o CNPJ configurado' }
    }
    try {
      // DPS inexistente: 404 prova que a API respondeu ao certificado; só falha de rede/TLS reprova.
      const probe = `DPS${config.codigoMunicipioEmissor}2${cnpj}00000${'0'.repeat(14)}1`
      const response = await this.#transport(
        `${resolveBaseUrl(config)}/dps/${probe}`,
        { method: 'GET', headers: { Accept: 'application/json' } },
        certificate,
        config.timeoutMs ?? NFSE_NACIONAL_DEFAULT_TIMEOUT_MS,
      )
      if (response.status === 401 || response.status === 403) {
        return { ok: false, message: `Sistema Nacional recusou o certificado (HTTP ${response.status})` }
      }
      return { ok: true, message: `Conexão com o Sistema Nacional OK (${config.environment})` }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  }

  async #get(
    config: NfseNacionalConfig,
    certificate: NfseNacionalCertificate,
    path: string,
  ): Promise<{ readonly status: number; readonly text: string }> {
    const response = await this.#transport(
      `${resolveBaseUrl(config)}${path}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      certificate,
      config.timeoutMs ?? NFSE_NACIONAL_DEFAULT_TIMEOUT_MS,
    )
    return { status: response.status, text: await response.text() }
  }

  async #post(
    config: NfseNacionalConfig,
    certificate: NfseNacionalCertificate,
    path: string,
    body: Record<string, string>,
  ): Promise<{ readonly status: number; readonly text: string }> {
    const response = await this.#transport(
      `${resolveBaseUrl(config)}${path}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      },
      certificate,
      config.timeoutMs ?? NFSE_NACIONAL_DEFAULT_TIMEOUT_MS,
    )
    return { status: response.status, text: await response.text() }
  }
}

function resolveBaseUrl(config: NfseNacionalConfig): string {
  return (config.baseUrl ?? NFSE_NACIONAL_BASE_URL[config.environment]).replace(/\/+$/, '')
}

function failure(code: string, message: string, rawResponse: unknown = null): FiscalResult {
  return { success: false, errorCode: code, errorMessage: message, rawResponse }
}

function parseJson(text: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

/** A API devolve `erros` (lista) ou `erro` (um); campos em `Codigo/Descricao/Complemento` ou minúsculos. */
function readErrors(body: Record<string, unknown> | undefined): ApiError[] {
  if (body === undefined) return []
  const raw = body['erros'] ?? body['erro']
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw]
  return list.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return []
    const record = item as Record<string, unknown>
    const code = String(record['Codigo'] ?? record['codigo'] ?? '')
    const description = String(record['Descricao'] ?? record['descricao'] ?? '')
    const complement = String(record['Complemento'] ?? record['complemento'] ?? '')
    if (code === '' && description === '') return []
    return [{ code, message: complement === '' ? description : `${description} ${complement}` }]
  })
}

function decodeGzipBase64(value: string): string {
  try {
    return gunzipSync(Buffer.from(value, 'base64')).toString('utf8')
  } catch (error) {
    throw new FiscalError('Resposta do Sistema Nacional com XML ilegível', 'INVALID_RESPONSE', String(error), null)
  }
}

function tryDecodeGzipBase64(value: string): string | undefined {
  try {
    return gunzipSync(Buffer.from(value, 'base64')).toString('utf8')
  } catch {
    return undefined
  }
}

function hasEvents(body: Record<string, unknown> | undefined): boolean {
  const events = body?.['eventos']
  if (Array.isArray(events)) return events.length > 0
  return typeof events === 'object' && events !== null && Object.keys(events).length > 0
}

function readTag(xml: string, name: string): string | undefined {
  return new RegExp(`<${name}>([^<]*)</${name}>`, 'u').exec(xml)?.[1]
}

function truncate(text: string): string {
  return text.length > 500 ? `${text.slice(0, 500)}…` : text
}

/** `codigoCancelamento` herdado do contrato NFS-e: 1 erro na emissão · 2 serviço não prestado · demais viram "outros" (9). */
function mapCancelMotive(code: CancelFiscalParams['codigoCancelamento']): NfseNacionalCancelMotive {
  if (code === '1') return '1'
  if (code === '2') return '2'
  return '9'
}
