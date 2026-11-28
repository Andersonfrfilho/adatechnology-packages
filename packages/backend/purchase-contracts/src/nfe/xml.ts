/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Leitor de XML mínimo para documento fiscal: elementos, atributos e texto. Sem DTD, sem entidade externa (nada de
 * XXE), sem dependência. Prefixo de namespace é descartado (`nfe:det` = `det`).
 */

export type XmlElement = {
  readonly name: string
  readonly attributes: Readonly<Record<string, string>>
  readonly children: XmlElement[]
  text: string
}

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decode(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1]?.toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1))
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return ENTITIES[entity.toLowerCase()] ?? match
  })
}

function localName(name: string): string {
  const index = name.indexOf(':')
  return index === -1 ? name : name.slice(index + 1)
}

export class XmlParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'XmlParseError'
  }
}

/** Limite de tamanho fica no chamador (o schema recusa XML acima de 5 MB). */
export function parseXml(source: string): XmlElement {
  const root: XmlElement = { name: '#root', attributes: {}, children: [], text: '' }
  const stack: XmlElement[] = [root]
  let index = 0
  while (index < source.length) {
    const open = source.indexOf('<', index)
    if (open === -1) break
    const parent = stack[stack.length - 1] as XmlElement
    if (open > index) parent.text += decode(source.slice(index, open))
    if (source.startsWith('<!--', open)) {
      const end = source.indexOf('-->', open + 4)
      if (end === -1) throw new XmlParseError('comentário sem fim')
      index = end + 3
      continue
    }
    if (source.startsWith('<![CDATA[', open)) {
      const end = source.indexOf(']]>', open + 9)
      if (end === -1) throw new XmlParseError('CDATA sem fim')
      parent.text += source.slice(open + 9, end)
      index = end + 3
      continue
    }
    if (source.startsWith('<!', open)) throw new XmlParseError('DOCTYPE não é aceito')
    if (source.startsWith('<?', open)) {
      const end = source.indexOf('?>', open + 2)
      if (end === -1) throw new XmlParseError('instrução sem fim')
      index = end + 2
      continue
    }
    const close = source.indexOf('>', open + 1)
    if (close === -1) throw new XmlParseError('tag sem fim')
    const raw = source.slice(open + 1, close)
    index = close + 1
    if (raw.startsWith('/')) {
      const name = localName(raw.slice(1).trim())
      const current = stack.pop()
      if (!current || current.name !== name) throw new XmlParseError(`fechamento inesperado de ${name}`)
      continue
    }
    const selfClosing = raw.endsWith('/')
    const body = selfClosing ? raw.slice(0, -1) : raw
    const nameMatch = /^\s*([^\s/>]+)/.exec(body)
    if (!nameMatch?.[1]) throw new XmlParseError('tag sem nome')
    const attributes: Record<string, string> = {}
    const attributePattern = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g
    let match: RegExpExecArray | null
    const rest = body.slice(nameMatch[0].length)
    while ((match = attributePattern.exec(rest)) !== null) {
      attributes[localName(match[1] as string)] = decode(match[3] ?? match[4] ?? '')
    }
    const element: XmlElement = { name: localName(nameMatch[1]), attributes, children: [], text: '' }
    parent.children.push(element)
    if (!selfClosing) stack.push(element)
  }
  if (stack.length !== 1) throw new XmlParseError('documento incompleto')
  return root
}

export function child(element: XmlElement | undefined, name: string): XmlElement | undefined {
  return element?.children.find((item) => item.name === name)
}

export function childrenOf(element: XmlElement | undefined, name: string): XmlElement[] {
  return element?.children.filter((item) => item.name === name) ?? []
}

export function textOf(element: XmlElement | undefined, name: string): string | null {
  const found = child(element, name)
  const value = found?.text.trim()
  return value ? value : null
}

/** Primeiro elemento com o nome em qualquer profundidade. */
export function find(element: XmlElement, name: string): XmlElement | undefined {
  for (const item of element.children) {
    if (item.name === name) return item
    const nested = find(item, name)
    if (nested) return nested
  }
  return undefined
}
