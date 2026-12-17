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

  test('lê o endereço do tomador quando a DPS o traz, e devolve vazio quando não traz', () => {
    const withAddress = xml.replace(
      /(<toma>[\s\S]*?<xNome>[^<]*<\/xNome>)/u,
      '$1<end><endNac><cMun>3554102</cMun><CEP>12091000</CEP></endNac><xLgr>AVENIDA DOM PEDRO I</xLgr><nro>6707</nro><xCpl>SALA 3</xCpl><xBairro>JARDIM BARONESA</xBairro></end>',
    )
    expect(parseNfseNacionalXmlForDanfse(withAddress).taker.address).toEqual({
      cityIbgeCode: '3554102',
      line: 'AVENIDA DOM PEDRO I, 6707 - SALA 3 - JARDIM BARONESA',
      postalCode: '12091-000',
    })
    expect(parseNfseNacionalXmlForDanfse(xml).taker.address).toEqual({ cityIbgeCode: '', line: '', postalCode: '' })
  })

  test('o PDF imprime o endereço do tomador sem derrubar a nota sem endereço', async () => {
    const withAddress = xml.replace(
      /(<toma>[\s\S]*?<xNome>[^<]*<\/xNome>)/u,
      '$1<end><endNac><cMun>3554102</cMun><CEP>12091000</CEP></endNac><xLgr>AVENIDA DOM PEDRO I</xLgr><nro>6707</nro><xBairro>JARDIM BARONESA</xBairro></end>',
    )
    for (const source of [withAddress, xml]) {
      const pdf = await renderNfseNacionalDanfse({ logo: null, notice: 'x', xml: source })
      expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-')
    }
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
