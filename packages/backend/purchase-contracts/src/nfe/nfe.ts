/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Lê o XML de uma NF-e modelo 55 recebida (`nfeProc` ou `NFe` sozinha) e devolve o que o recebimento precisa:
 * emitente, número, chave, itens (código do fornecedor, quantidade, unidade, preço, lote e validade do `rastro`),
 * frete, desconto e duplicatas. Não valida assinatura nem consulta a SEFAZ: é leitura para preencher a conferência.
 */

import { parseDecimal } from '@adatechnology/recipe-contracts'

import { money, quantityText } from '../rules/money'
import { child, childrenOf, find, parseXml, textOf, XmlParseError, type XmlElement } from './xml'

export type NfeItem = {
  /** `nItem` da nota (1…990). */
  readonly itemNumber: number
  readonly supplierSku: string
  readonly ean: string | null
  readonly description: string
  readonly ncm: string | null
  readonly cfop: string | null
  /** Unidade comercial (`CX`, `UN`, `KG`), como veio. */
  readonly unit: string
  readonly quantity: string
  readonly unitPrice: string
  readonly total: string
  readonly discount: string
  readonly freight: string
  readonly batches: readonly {
    readonly batchCode: string
    readonly quantity: string
    readonly expiresAt: string | null
  }[]
}

export type NfeInstallment = { readonly number: string; readonly dueDate: string; readonly amount: string }

export type ParsedNfe = {
  readonly accessKey: string
  readonly number: string
  readonly series: string | null
  /** ISO com fuso, como na nota. */
  readonly issuedAt: string | null
  readonly issuer: { readonly document: string | null; readonly name: string; readonly tradeName: string | null }
  readonly recipientDocument: string | null
  readonly items: readonly NfeItem[]
  readonly totals: {
    readonly products: string
    readonly freight: string
    readonly discount: string
    readonly other: string
    readonly total: string
  }
  readonly installments: readonly NfeInstallment[]
}

export class NfeParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NfeParseError'
  }
}

/** Valor da nota (`10.50`, `3.0000`) → texto decimal normalizado; aceita até 10 casas e arredonda para 4. */
function decimalOf(text: string | null, fallback = '0'): string {
  const value = (text ?? fallback).trim()
  if (!/^\d+(\.\d+)?$/.test(value)) throw new NfeParseError(`valor inválido: ${value}`)
  const [whole = '0', fraction = ''] = value.split('.')
  const rounded = fraction.length > 4 ? roundFraction(whole, fraction) : `${whole}.${fraction || '0'}`
  return quantityText(parseDecimal(rounded))
}

function roundFraction(whole: string, fraction: string): string {
  const scaled = BigInt(whole + fraction.slice(0, 4))
  const next = Number(fraction[4] ?? '0')
  const value = next >= 5 ? scaled + 1n : scaled
  const text = value.toString().padStart(5, '0')
  return `${text.slice(0, -4)}.${text.slice(-4)}`
}

function moneyOf(text: string | null): string {
  return money(parseDecimal(decimalOf(text)))
}

function dateOnly(text: string | null): string | null {
  if (!text) return null
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text.trim())
  return match?.[1] ?? null
}

function parseItem(det: XmlElement): NfeItem {
  const prod = child(det, 'prod')
  if (!prod) throw new NfeParseError('item sem prod')
  const itemNumber = Number(det.attributes.nItem ?? '0')
  const ean = textOf(prod, 'cEAN')
  const batches = childrenOf(prod, 'rastro').map((rastro) => ({
    batchCode: textOf(rastro, 'nLote') ?? '',
    quantity: decimalOf(textOf(rastro, 'qLote')),
    expiresAt: dateOnly(textOf(rastro, 'dVal')),
  }))
  // Medicamento usa `med` sem `rastro` em versões antigas; o lote fica sem informação.
  return {
    itemNumber: Number.isInteger(itemNumber) ? itemNumber : 0,
    supplierSku: textOf(prod, 'cProd') ?? '',
    ean: ean && ean.toUpperCase() !== 'SEM GTIN' ? ean : null,
    description: textOf(prod, 'xProd') ?? '',
    ncm: textOf(prod, 'NCM'),
    cfop: textOf(prod, 'CFOP'),
    unit: (textOf(prod, 'uCom') ?? 'UN').toUpperCase(),
    quantity: decimalOf(textOf(prod, 'qCom')),
    unitPrice: decimalOf(textOf(prod, 'vUnCom')),
    total: moneyOf(textOf(prod, 'vProd')),
    discount: moneyOf(textOf(prod, 'vDesc')),
    freight: moneyOf(textOf(prod, 'vFrete')),
    batches: batches.filter((batch) => batch.batchCode !== ''),
  }
}

export function parseNfeXml(xml: string): ParsedNfe {
  let root: XmlElement
  try {
    root = parseXml(xml)
  } catch (error) {
    throw new NfeParseError(error instanceof XmlParseError ? error.message : 'XML ilegível')
  }
  const infNFe = find(root, 'infNFe')
  if (!infNFe) throw new NfeParseError('não é uma NF-e (sem infNFe)')
  const ide = child(infNFe, 'ide')
  const model = textOf(ide, 'mod')
  if (model && model !== '55' && model !== '65') throw new NfeParseError(`modelo ${model} não é NF-e`)
  const idAttribute = infNFe.attributes.Id ?? ''
  const fromProtocol = find(root, 'chNFe')?.text.trim() ?? ''
  const accessKey = (/(\d{44})/.exec(idAttribute)?.[1] ?? fromProtocol).trim()
  if (!/^\d{44}$/.test(accessKey)) throw new NfeParseError('chave de acesso ausente ou inválida')
  const emit = child(infNFe, 'emit')
  const dest = child(infNFe, 'dest')
  const icmsTot = child(child(infNFe, 'total'), 'ICMSTot')
  const items = childrenOf(infNFe, 'det').map(parseItem)
  if (items.length === 0) throw new NfeParseError('nota sem itens')
  const installments = childrenOf(child(infNFe, 'cobr'), 'dup').map((dup) => ({
    number: textOf(dup, 'nDup') ?? '',
    dueDate: dateOnly(textOf(dup, 'dVenc')) ?? '',
    amount: moneyOf(textOf(dup, 'vDup')),
  }))
  return {
    accessKey,
    number: textOf(ide, 'nNF') ?? '',
    series: textOf(ide, 'serie'),
    issuedAt: textOf(ide, 'dhEmi') ?? textOf(ide, 'dEmi'),
    issuer: {
      document: textOf(emit, 'CNPJ') ?? textOf(emit, 'CPF'),
      name: textOf(emit, 'xNome') ?? '',
      tradeName: textOf(emit, 'xFant'),
    },
    recipientDocument: textOf(dest, 'CNPJ') ?? textOf(dest, 'CPF'),
    items,
    totals: {
      products: moneyOf(textOf(icmsTot, 'vProd')),
      freight: moneyOf(textOf(icmsTot, 'vFrete')),
      discount: moneyOf(textOf(icmsTot, 'vDesc')),
      other: moneyOf(textOf(icmsTot, 'vOutro')),
      total: moneyOf(textOf(icmsTot, 'vNF')),
    },
    installments: installments.filter((item) => item.dueDate !== ''),
  }
}
