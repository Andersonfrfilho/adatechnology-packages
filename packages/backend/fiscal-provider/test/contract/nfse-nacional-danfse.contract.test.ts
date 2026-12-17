import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  NfseDanfseXmlInvalidError,
  parseNfseNacionalXmlForDanfse,
  renderNfseNacionalDanfse,
} from '../../src/nfse-nacional/danfse'
import { describeIbsCbsCodes } from '../../src/nfse-nacional/danfse/render'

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
  test('IBS/CBS: descreve só código conhecido; desconhecido sai como "Cód. N", sem descrição inventada', () => {
    expect(describeIbsCbsCodes({ classification: '000001', cst: '000', operationIndicator: '070101' })).toEqual({
      classification: '000001 - Situações tributadas integralmente pelo IBS e CBS.',
      cst: '000 - Tributação integral',
      operation: '070101 - Serviço de transporte de carga',
    })
    const unknown = describeIbsCbsCodes({ classification: '654321', cst: '410', operationIndicator: '123456' })
    expect(unknown).toEqual({ classification: 'Cód. 654321', cst: 'Cód. 410', operation: 'Cód. 123456' })
    expect(JSON.stringify(unknown)).not.toContain('transporte')
    expect(describeIbsCbsCodes({ classification: '', cst: '', operationIndicator: '' })).toEqual({
      classification: '',
      cst: '',
      operation: '',
    })
  })

  test('carimbo CANCELADA muda o PDF e não toca no XML autorizado', async () => {
    const original = `${xml}`
    const parsedBefore = parseNfseNacionalXmlForDanfse(xml)
    const plain = await renderNfseNacionalDanfse({ compress: false, xml })
    const cancelled = await renderNfseNacionalDanfse({ cancelled: true, compress: false, xml })
    expect(cancelled.bytes.equals(plain.bytes)).toBe(false)
    // pdfkit escreve o texto em hex e parte a palavra nos ajustes de kerning ("<4341> 20 <4e...>"): junta antes.
    const glyphs = (pdf: { bytes: Buffer }) =>
      pdf.bytes
        .toString('latin1')
        .toLowerCase()
        .replace(/>\s*-?[\d.]+\s*</g, '')
    const stamp = Buffer.from('CANCELADA').toString('hex')
    expect(glyphs(cancelled)).toContain(stamp)
    expect(glyphs(plain)).not.toContain(stamp)
    expect(cancelled.pageCount).toBe(plain.pageCount)
    expect(xml).toBe(original)
    expect(parseNfseNacionalXmlForDanfse(xml)).toEqual(parsedBefore)
  })
})
