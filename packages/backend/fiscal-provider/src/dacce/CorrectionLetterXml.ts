/**
 * Copyright (c) 2026 Ada Technology.
 * Licensed under the MIT License.
 */

import { XMLParser, XMLValidator } from 'fast-xml-parser'

import { CorrectionLetterXmlError } from '../errors/CorrectionLetterXml.error'

const ACCESS_KEY_LENGTH = 44
const STATE_CODE_START = 0
const STATE_CODE_END = 2
const SERIES_START = 22
const NUMBER_START = 25
const NUMBER_END = 34
const LEADING_ZEROS = /^0+(?=\d)/u
const MAX_XML_BYTES = 5 * 1024 * 1024
const FORBIDDEN_DECLARATION = /<!\s*(?:DOCTYPE|ENTITY)\b/iu

export type CorrectionLetterEnvironment = 'homologation' | 'production' | 'unknown'

/** O que o DACCE imprime, lido só do XML do evento (e do retorno da SEFAZ, quando vem junto). */
export type CorrectionLetterDocument = {
  readonly accessKey: string
  readonly authorTaxId: string
  readonly conditionsOfUse: string
  readonly correctionText: string
  readonly environment: CorrectionLetterEnvironment
  readonly number: string
  readonly occurredAt: string
  readonly protocol: string
  readonly registeredAt: string
  readonly sequence: string
  readonly series: string
  /** cOrgao do evento: código IBGE da UF (ou 91 para o Ambiente Nacional). */
  readonly authorityCode: string
  /** cStat do retEvento quando o XML traz o retorno da SEFAZ; vazio no evento avulso. */
  readonly statusCode: string
}

type XmlNode = Record<string, unknown>

/** `parseTagValue: false` mantém texto como texto; `removeNSPrefix` cobre o XML com prefixo de namespace. */
const XML_PARSER = new XMLParser({
  attributeNamePrefix: '@',
  ignoreAttributes: false,
  parseAttributeValue: false,
  parseTagValue: false,
  removeNSPrefix: true,
  trimValues: true,
})

/** Aceita `procEventoNFe` (evento + retorno) e o `evento` avulso, com ou sem namespace. */
export function parseCorrectionLetterXml(xml: string): CorrectionLetterDocument {
  if (Buffer.byteLength(xml, 'utf8') > MAX_XML_BYTES) throw new CorrectionLetterXmlError('document too large')
  if (FORBIDDEN_DECLARATION.test(xml)) throw new CorrectionLetterXmlError('forbidden declaration')
  if (XMLValidator.validate(xml) !== true) throw new CorrectionLetterXmlError('XML is not well formed')

  const root = asNode(XML_PARSER.parse(xml))
  if (root === undefined) throw new CorrectionLetterXmlError('empty document')

  const envelope = child(root, 'procEventoNFe')
  const event = child(envelope ?? root, 'evento')
  if (event === undefined) throw new CorrectionLetterXmlError('missing evento element')

  const info = child(event, 'infEvento')
  if (info === undefined) throw new CorrectionLetterXmlError('missing infEvento element')
  const detail = child(info, 'detEvento')
  const returned = child(child(envelope, 'retEvento'), 'infEvento')

  const accessKey = requiredText(info, 'chNFe')
  if (accessKey.length !== ACCESS_KEY_LENGTH) throw new CorrectionLetterXmlError('malformed access key')

  return {
    accessKey,
    authorTaxId: text(info, 'CNPJ') ?? text(info, 'CPF') ?? '',
    authorityCode: text(info, 'cOrgao') ?? accessKey.slice(STATE_CODE_START, STATE_CODE_END),
    conditionsOfUse: text(detail, 'xCondUso') ?? '',
    correctionText: requiredText(detail ?? {}, 'xCorrecao'),
    environment: resolveEnvironment(text(info, 'tpAmb')),
    number: accessKey.slice(NUMBER_START, NUMBER_END).replace(LEADING_ZEROS, ''),
    occurredAt: requiredText(info, 'dhEvento'),
    protocol: text(returned, 'nProt') ?? '',
    registeredAt: text(returned, 'dhRegEvento') ?? '',
    sequence: requiredText(info, 'nSeqEvento'),
    series: accessKey.slice(SERIES_START, NUMBER_START).replace(LEADING_ZEROS, ''),
    statusCode: text(returned, 'cStat') ?? '',
  }
}

function resolveEnvironment(value: string | undefined): CorrectionLetterEnvironment {
  if (value === '2') return 'homologation'
  if (value === '1') return 'production'
  return 'unknown'
}

function asNode(value: unknown): XmlNode | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  return value as XmlNode
}

function child(node: XmlNode | undefined, tag: string): XmlNode | undefined {
  return node === undefined ? undefined : asNode(node[tag])
}

function text(node: XmlNode | undefined, tag: string): string | undefined {
  if (node === undefined) return undefined
  const value = node[tag]
  if (typeof value !== 'string' || value.length === 0) return undefined
  return value
}

function requiredText(node: XmlNode, tag: string): string {
  const value = text(node, tag)
  if (value === undefined) throw new CorrectionLetterXmlError(`missing element ${tag}`)
  return value
}
