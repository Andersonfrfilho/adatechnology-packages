import { describe, expect, test } from 'bun:test'
import { FiscalValidationError } from '../../src/errors/FiscalError'
import { buildDps } from '../../src/nfse-nacional/NfseNacionalDpsBuilder'
import { NfseNacionalProvider, type NfseNacionalTransport } from '../../src/providers/NfseNacionalProvider'
import type { NfseNacionalConfig, NfseNacionalData } from '../../src/types'
import { createTestPfx } from '../fixtures/nfse-nacional/certificate.fixture'

// IBS/CBS sem padrão: indFinal, cIndOp, CST e cClassTrib são decisão fiscal de quem emite. Dados fictícios.
const CNPJ = '11222333000181'
const NOW = new Date('2026-12-17T15:00:00.000Z')
const pfx = createTestPfx({ cnpj: CNPJ, password: 'senha-teste' })

const config: NfseNacionalConfig = {
  model: 'nfse-nacional',
  environment: 'homologacao',
  cnpj: CNPJ,
  ...pfx,
  codigoMunicipioEmissor: '3550308',
  opcaoSimplesNacional: '3',
  regimeApuracaoSimples: '1',
}

const IBSCBS = {
  indicadorFinal: '1',
  indicadorOperacao: '123456',
  cst: '410',
  classificacaoTributaria: '654321',
} as const

const data: NfseNacionalData = {
  numeroDps: 9,
  tomador: { documento: '52998224725', nome: 'Pessoa Exemplo' },
  servico: {
    codigoTributacaoNacional: '090101',
    codigoNbs: '105011900',
    descricao: 'Serviço de exemplo',
    codigoMunicipioPrestacao: '3550308',
    valor: 100,
  },
  ibscbs: IBSCBS,
}

const semIbs: NfseNacionalData = { ...data, ibscbs: undefined }

function validationError(run: () => unknown): FiscalValidationError {
  try {
    run()
  } catch (error) {
    if (error instanceof FiscalValidationError) return error
    throw error
  }
  throw new Error('esperava FiscalValidationError')
}

describe('NFS-e Nacional — IBS/CBS sem padrão fiscal', () => {
  test('grupo IBS/CBS ausente com a reforma ligada é recusado, sem 070101/000/000001 inventados', () => {
    for (const layoutVersion of ['1.02', '1.01'] as const) {
      const error = validationError(() => buildDps({ ...config, layoutVersion }, semIbs, NOW))
      expect(error.code).toBe('FISCAL_VALIDATION_ERROR')
      expect(error.rawResponse).toEqual({ field: 'ibscbs.indicadorFinal' })
      expect(error.message).toContain('ibscbs.indicadorOperacao')
      expect(error.message).toContain('ibscbs.cst')
      expect(error.message).toContain('ibscbs.classificacaoTributaria')
      expect(error.message).toContain('ibscbs: false')
    }
  })

  test('cada campo ausente é apontado pelo field exato', () => {
    const cases = [
      ['indicadorFinal', 'ibscbs.indicadorFinal'],
      ['indicadorOperacao', 'ibscbs.indicadorOperacao'],
      ['cst', 'ibscbs.cst'],
      ['classificacaoTributaria', 'ibscbs.classificacaoTributaria'],
    ] as const
    for (const [key, field] of cases) {
      const ibscbs = { ...IBSCBS, [key]: undefined }
      const error = validationError(() => buildDps(config, { ...data, ibscbs }, NOW))
      expect(error.rawResponse).toEqual({ field })
      expect(error.message).toContain(field)
    }
  })

  test('formato: cIndOp 6 dígitos, CST 3, cClassTrib 6, indFinal 0|1 — recusa injeção de XML', () => {
    const cases = [
      [{ indicadorOperacao: '12345' }, 'ibscbs.indicadorOperacao'],
      [{ indicadorOperacao: '123456</cIndOp><x>' }, 'ibscbs.indicadorOperacao'],
      [{ cst: '0001' }, 'ibscbs.cst'],
      [{ cst: '0&0' }, 'ibscbs.cst'],
      [{ classificacaoTributaria: '00000A' }, 'ibscbs.classificacaoTributaria'],
      [{ indicadorFinal: '2' }, 'ibscbs.indicadorFinal'],
    ] as const
    for (const [override, field] of cases) {
      const ibscbs = { ...IBSCBS, ...override } as NfseNacionalData['ibscbs']
      const error = validationError(() => buildDps(config, { ...data, ibscbs }, NOW))
      expect(error.rawResponse).toEqual({ field })
    }
  })

  test('valores informados vão como vieram, sem trocar por padrão', () => {
    const dps = buildDps(config, data, NOW)
    expect(dps.xml).toContain(
      '<IBSCBS><indFinal>1</indFinal><cIndOp>123456</cIndOp><valores><trib><CST>410</CST><cClassTrib>654321</cClassTrib></trib></valores></IBSCBS>',
    )
    expect(dps.xml).not.toContain('070101')
    expect(dps.xml).not.toContain('000001')
  })

  test('ibscbs: false continua omitindo o grupo; sem a reforma nada é exigido', () => {
    expect(buildDps(config, { ...semIbs, ibscbs: false }, NOW).xml).not.toContain('IBSCBS')
    const v100 = buildDps({ ...config, layoutVersion: '1.00' }, semIbs, NOW)
    expect(v100.xml).not.toContain('IBSCBS')
    const semReforma = buildDps({ ...config, camposReformaTributaria: false }, semIbs, NOW)
    expect(semReforma.xml).not.toContain('IBSCBS')
  })

  test('emit recusa antes de enviar: nenhuma chamada à Sefin', async () => {
    const urls: string[] = []
    const transport: NfseNacionalTransport = async (url) => {
      urls.push(url)
      return new Response('{}', { status: 201 })
    }
    const result = await new NfseNacionalProvider({ clock: () => NOW, transport }).emit({
      referenceId: 'r',
      items: [],
      payments: [],
      totalAmount: 0,
      discountAmount: 0,
      config,
      nfseNacionalData: semIbs,
    })
    expect(result).toMatchObject({ success: false, errorCode: 'FISCAL_VALIDATION_ERROR' })
    expect(urls).toHaveLength(0)
  })
})
