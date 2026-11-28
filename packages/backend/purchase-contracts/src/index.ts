/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export * from './purchase.types'
export * from './reports.types'
export * from './schemas'
export * from './errors'
export * from './providers'
export * from './rules/orderStatus'
export * from './rules/totals'
export * from './rules/suggestion'
export * from './rules/schedule'
export * from './rules/orderMessage'
export { money, quantityText, lineTotal, centsOf, MONEY_SCALE } from './rules/money'
export { parseNfeXml, NfeParseError } from './nfe/nfe'
export type { ParsedNfe, NfeItem, NfeInstallment } from './nfe/nfe'
// Aritmética exata do `recipe-contracts`, reexportada para o módulo e a tela não precisarem de dois imports.
export { add, compare, subtract, multiply, ZERO } from './rules/money'
export type { Rational } from './rules/money'
