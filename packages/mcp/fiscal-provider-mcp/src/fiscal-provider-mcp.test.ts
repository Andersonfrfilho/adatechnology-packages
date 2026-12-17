/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * CNPJ/CPF usados aqui são fictícios com dígito verificador válido.
 */
import { describe, expect, it } from 'bun:test'

import { buildChecklist } from './checklist.util'
import { parseEnvironment } from './fiscal-provider-mcp.constant'
import { NFSE_NACIONAL_ERRORS, extractErrorCode, findError } from './nfse-nacional-errors.constant'
import { PreviewDpsError, previewDps, type PreviewDpsInput } from './preview-dps.util'
import { isCpfValid, validateTaxId } from './tax-id.util'

const PRESTADOR = '11222333000181'
const TOMADOR_CPF = '52998224725'
const NOW = new Date('2026-12-10T15:00:00Z')
/** Códigos IBS/CBS fictícios: o SDK não tem padrão e os reais vêm do contador. */
const IBSCBS = {
  indicadorFinal: '1',
  indicadorOperacao: '123456',
  cst: '410',
  classificacaoTributaria: '654321',
} as const

function hospedagem(overrides: { environment?: 'homologacao' | 'producao'; documento?: string } = {}): PreviewDpsInput {
  return {
    config: {
      environment: overrides.environment ?? 'homologacao',
      cnpj: PRESTADOR,
      codigoMunicipioEmissor: '3550308',
      opcaoSimplesNacional: '3',
    },
    data: {
      numeroDps: '1',
      tomador: { documento: overrides.documento ?? TOMADOR_CPF, nome: 'Fulano de Tal' },
      servico: {
        codigoTributacaoNacional: '090101',
        codigoNbs: '105011900',
        descricao: 'Hospedagem',
        codigoMunicipioPrestacao: '3550308',
        valor: 100,
      },
      ibscbs: IBSCBS,
    },
  }
}

describe('configuração', () => {
  it('padrão é homologação e valor desconhecido falha no boot nomeando a variável', () => {
    expect(parseEnvironment({}).NFSE_NACIONAL_DEFAULT_ENVIRONMENT).toBe('homologacao')
    expect(() => parseEnvironment({ NFSE_NACIONAL_DEFAULT_ENVIRONMENT: 'prod' })).toThrow(
      /NFSE_NACIONAL_DEFAULT_ENVIRONMENT/,
    )
  })
})

describe('validate_tax_id', () => {
  it('aceita CPF e CNPJ válidos, com e sem máscara', () => {
    expect(validateTaxId('529.982.247-25')).toMatchObject({ kind: 'cpf', valid: true, normalized: TOMADOR_CPF })
    expect(validateTaxId('11.222.333/0001-81')).toMatchObject({ kind: 'cnpj', valid: true, normalized: PRESTADOR })
  })

  it('recusa CNPJ com dígito errado, CPF repetido e tamanho estranho', () => {
    expect(validateTaxId('11222333000182')).toMatchObject({ kind: 'cnpj', valid: false })
    expect(isCpfValid('11111111111')).toBe(false)
    expect(validateTaxId('52998224726').valid).toBe(false)
    expect(validateTaxId('123')).toMatchObject({ kind: 'desconhecido', valid: false })
  })
})

describe('nfse_nacional_preview_dps', () => {
  it('hospedagem no Simples em homologação: Id de 45 caracteres, versao 1.02 e IBSCBS', () => {
    const result = previewDps(hospedagem(), NOW)
    expect(result.id).toBe('DPS355030821122233300018100001000000000000001')
    expect(result.idLength).toBe(45)
    expect(result).toMatchObject({ versao: '1.02', tpAmb: '2', ibscbsIncluido: true })
    expect(result.xml).toContain('<cTribNac>090101</cTribNac>')
    expect(result.xml).toContain('<cNBS>105011900</cNBS>')
    expect(result.avisos.join('\n')).toMatch(/E0316/)
  })

  it('homologação 1.02 com IBS/CBS sem NBS é recusada citando E0322', () => {
    const input = hospedagem()
    const semNbs = { ...input, data: { ...input.data, servico: { ...input.data.servico, codigoNbs: undefined } } }
    expect(() => previewDps(semNbs, NOW)).toThrow(PreviewDpsError)
    expect(() => previewDps(semNbs, NOW)).toThrow(/E0322/)
  })

  it('IBS/CBS sem os códigos é recusado nomeando o campo; nada de 070101/000001 inventado', () => {
    const input = hospedagem()
    const semIbs = { ...input.data, ibscbs: undefined }
    let thrown: unknown
    try {
      previewDps({ ...input, data: semIbs }, NOW)
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(PreviewDpsError)
    expect((thrown as PreviewDpsError).field).toBe('ibscbs.indicadorFinal')
    expect((thrown as PreviewDpsError).message).toMatch(/ibscbs: false/)

    const result = previewDps(input, NOW)
    expect(result.xml).toContain('<cIndOp>123456</cIndOp>')
    expect(result.xml).not.toContain('070101')
    expect(result.avisos.join('\n')).toMatch(/IBS\/CBS.*contador/)
  })

  it('layoutVersion explícito: 1.01 continua possível e avisa que a produção restrita recusa (E1235)', () => {
    const input = hospedagem()
    const result = previewDps({ ...input, config: { ...input.config, layoutVersion: '1.01' } }, NOW)
    expect(result.versao).toBe('1.01')
    expect(result.avisos.join('\n')).toMatch(/E1235/)
  })

  it('produção emite 1.00 sem IBSCBS e avisa que o NBS é descartado', () => {
    const result = previewDps(hospedagem({ environment: 'producao' }), NOW)
    expect(result).toMatchObject({ versao: '1.00', tpAmb: '1', ibscbsIncluido: false })
    expect(result.xml).not.toContain('finNFSe')
    expect(result.xml).not.toContain('cNBS')
    expect(result.avisos.join('\n')).toMatch(/versao 1\.00 sem finNFSe, indDest e IBSCBS/)
    expect(result.avisos.join('\n')).toMatch(/cNBS não vai no XML/)
  })

  it('recusa tomador sem documento', () => {
    expect(() => previewDps(hospedagem({ documento: '' }), NOW)).toThrow(PreviewDpsError)
    expect(() => previewDps(hospedagem({ documento: '' }), NOW)).toThrow(/tomador\.documento/)
  })

  it('avisa, sem recusar, quando o CPF do tomador tem dígito verificador inválido', () => {
    const result = previewDps(hospedagem({ documento: '52998224726' }), NOW)
    expect(result.avisos.join('\n')).toMatch(/Documento do tomador: CPF com dígito verificador inválido/)
  })

  it('número de DPS fora do intervalo vira erro de campo', () => {
    const input = hospedagem()
    expect(() => previewDps({ ...input, data: { ...input.data, numeroDps: '1234567890123456' } }, NOW)).toThrow(
      /numeroDps/,
    )
  })
})

describe('nfse_nacional_explain_error', () => {
  it('E0014 diz para consultar e adotar, e marca a fonte como não oficial', () => {
    const entry = findError('[E0014] DPS já convertida')
    expect(entry).toMatchObject({ code: 'E0014', source: 'terceiros', mayHaveIssued: true })
    expect(entry?.action).toMatch(/Consulte/)
  })

  it('E1235, E0322 e E0316 vêm do que foi medido na produção restrita, não de guia de terceiros', () => {
    expect(findError('[E1235] Falha no esquema XML')).toMatchObject({ code: 'E1235', source: 'medido' })
    expect(findError('E1235')?.action).toMatch(/1\.02/)
    expect(findError('E0322')).toMatchObject({ code: 'E0322', source: 'medido' })
    expect(findError('E0316')).toMatchObject({ code: 'E0316', source: 'medido', mayHaveIssued: false })
    expect(findError('E0014')?.action).not.toMatch(/só trata como ambígua/)
  })

  it('HTTP 5xx é ambíguo; código desconhecido não inventa causa', () => {
    expect(findError('HTTP_503')).toMatchObject({ source: 'sdk', mayHaveIssued: true })
    expect(findError('E9999')).toBeUndefined()
    expect(extractErrorCode('E9999 qualquer')).toBe('E9999')
    expect(extractErrorCode('sem código')).toBeUndefined()
  })

  it('FISCAL_VALIDATION_ERROR explica o IBS/CBS sem padrão', () => {
    expect(findError('FISCAL_VALIDATION_ERROR')?.meaning).toMatch(/ibscbs/)
  })

  it('todo código do catálogo é recuperável pelo próprio código', () => {
    for (const entry of NFSE_NACIONAL_ERRORS) expect(findError(entry.code)?.code).toBe(entry.code)
  })
})

describe('nfse_nacional_checklist', () => {
  it('sem nada informado, lista os pré-requisitos e não fica pronto', () => {
    const result = buildChecklist({})
    expect(result.pronto).toBe(false)
    const items = result.faltam.map((item) => item.item)
    expect(items).toEqual(
      expect.arrayContaining(['Certificado A1', 'cTribNac', 'Numeração da DPS', 'Tomador com CPF ou CNPJ']),
    )
  })

  it('caso completo de hospedagem fica pronto, com a receita em atenção', () => {
    const result = buildChecklist({
      environment: 'homologacao',
      cnpjPrestador: PRESTADOR,
      certificadoA1Disponivel: true,
      certificadoCnpjConfere: true,
      codigoMunicipioEmissor: '3550308',
      municipioAderenteAoEmissorNacional: true,
      codigoTributacaoNacional: '090101',
      codigoNbs: '101010100',
      ibscbs: IBSCBS,
      opcaoSimplesNacional: '3',
      regimeApuracaoSimples: '1',
      numeracaoDpsControlada: true,
      tomadorDocumento: TOMADOR_CPF,
      tomadorNome: 'Fulano',
      valorServico: 100,
      descricaoServico: 'Hospedagem',
      caso: 'hospedagem',
    })
    expect(result.faltam).toEqual([])
    expect(result.pronto).toBe(true)
    expect(result.atencao.map((item) => item.item)).toContain('Receita de hospedagem')
  })

  it('CNPJ do prestador inválido e tomador sem documento aparecem em faltam', () => {
    const result = buildChecklist({ cnpjPrestador: '11222333000182', tomadorDocumento: '' })
    const detail = result.faltam.map((item) => `${item.item}: ${item.detalhe}`).join('\n')
    expect(detail).toMatch(/CNPJ do prestador: CNPJ com dígito verificador inválido/)
    expect(detail).toMatch(/Tomador com CPF ou CNPJ: O SDK não emite para tomador não identificado/)
  })

  it('IBS/CBS: com a reforma ligada os quatro códigos faltam; formato errado e ibscbs: false são tratados', () => {
    const faltam = (input: Parameters<typeof buildChecklist>[0]) =>
      buildChecklist(input)
        .faltam.map((item) => `${item.item}: ${item.detalhe}`)
        .join('\n')
    expect(faltam({ environment: 'homologacao' })).toMatch(/IBS\/CBS: .*ibscbs\.indicadorOperacao/)
    expect(faltam({ environment: 'homologacao', ibscbs: { ...IBSCBS, cst: '1' } })).toMatch(/IBS\/CBS: .*ibscbs\.cst/)
    expect(faltam({ environment: 'homologacao', ibscbs: IBSCBS })).not.toMatch(/IBS\/CBS/)
    expect(faltam({ environment: 'homologacao', ibscbs: false })).not.toMatch(/IBS\/CBS/)
    expect(faltam({ environment: 'producao' })).not.toMatch(/IBS\/CBS/)
  })

  it('NBS é obrigatório com a reforma ligada e só atenção em produção', () => {
    expect(buildChecklist({ environment: 'homologacao' }).faltam.map((item) => item.item)).toContain('NBS')
    expect(buildChecklist({ environment: 'producao' }).faltam.map((item) => item.item)).not.toContain('NBS')
  })
})
