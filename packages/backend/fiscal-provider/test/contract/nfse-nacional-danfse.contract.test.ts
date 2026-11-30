import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  NfseDanfseXmlInvalidError,
  parseNfseNacionalXmlForDanfse,
  renderNfseNacionalDanfse,
} from '../../src/nfse-nacional/danfse'

const xml = readFileSync(join(__dirname, '../fixtures/nfse-nacional/nfse-autorizada-simples.xml'), 'utf8')
// PNG 1x1 válido
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

describe('DANFSe da NFS-e Nacional', () => {
  test('lê o XML autorizado do Simples Nacional sem inventar ISS nem IBS/CBS', () => {
    const doc = parseNfseNacionalXmlForDanfse(xml)
    expect(doc.accessKey).toHaveLength(50)
    expect(doc.simplesNational).toBe(true)
    expect(doc.amounts.issqn).toBe('')
    expect(doc.ibscbs).toBeUndefined()
    expect(doc.amounts.service).toBe('1524.07')
    expect(doc.environment).toBe('production')
  })

  test('ambGer não é o ambiente: só tpAmb 2 vira produção restrita', () => {
    const restricted = xml.replace(/<tpAmb>1<\/tpAmb>/u, '<tpAmb>2</tpAmb>')
    expect(parseNfseNacionalXmlForDanfse(restricted).environment).toBe('homologation')
  })

  test('gera PDF com e sem logo, e logo ilegível não derruba o documento', async () => {
    const withLogo = await renderNfseNacionalDanfse({ logo: PNG, xml })
    const without = await renderNfseNacionalDanfse({ xml })
    const broken = await renderNfseNacionalDanfse({ logo: Buffer.from('não é imagem'), xml })
    for (const pdf of [withLogo, without, broken]) {
      expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-')
      expect(pdf.pageCount).toBe(1)
    }
    expect(withLogo.bytes.byteLength).toBeGreaterThan(without.bytes.byteLength)
  })

  test('XML malformado ou sem chave é recusado com o motivo estrutural', async () => {
    await expect(renderNfseNacionalDanfse({ xml: '<a>' })).rejects.toBeInstanceOf(NfseDanfseXmlInvalidError)
    await expect(renderNfseNacionalDanfse({ xml: '<NFSe><infNFSe Id="NFS1"/></NFSe>' })).rejects.toThrow(
      'invalid access key',
    )
  })
})
