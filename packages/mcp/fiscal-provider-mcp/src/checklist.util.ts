/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Checklist de pré-requisitos da NFS-e Nacional. Recebe o que o usuário já tem e devolve o que falta.
 * Só confere o que o SDK realmente valida ou o que ele não consegue conferir (marcado como "não verificado").
 */

import { isCnpjValid } from '@adatechnology/fiscal-provider'

import { validateTaxId } from './tax-id.util'

export type ChecklistInput = {
  readonly environment?: 'homologacao' | 'producao' | undefined
  readonly cnpjPrestador?: string | undefined
  readonly certificadoA1Disponivel?: boolean | undefined
  readonly certificadoCnpjConfere?: boolean | undefined
  readonly codigoMunicipioEmissor?: string | undefined
  readonly municipioAderenteAoEmissorNacional?: boolean | undefined
  readonly codigoTributacaoNacional?: string | undefined
  readonly codigoNbs?: string | undefined
  readonly opcaoSimplesNacional?: '1' | '2' | '3' | undefined
  readonly regimeApuracaoSimples?: '1' | '2' | '3' | undefined
  readonly camposReformaTributaria?: boolean | undefined
  /** Grupo IBS/CBS que o usuário já tem; `false` = não enviar o grupo. */
  readonly ibscbs?:
    | false
    | {
        readonly indicadorFinal?: string | undefined
        readonly indicadorOperacao?: string | undefined
        readonly cst?: string | undefined
        readonly classificacaoTributaria?: string | undefined
      }
    | undefined
  readonly serieDps?: string | undefined
  readonly numeracaoDpsControlada?: boolean | undefined
  readonly tomadorDocumento?: string | undefined
  readonly tomadorNome?: string | undefined
  readonly valorServico?: string | number | undefined
  readonly descricaoServico?: string | undefined
  readonly caso?: 'hospedagem' | 'generico' | undefined
}

export type ChecklistItem = { readonly item: string; readonly detalhe: string }

export type ChecklistResult = {
  readonly pronto: boolean
  readonly faltam: readonly ChecklistItem[]
  readonly atencao: readonly ChecklistItem[]
  readonly ok: readonly string[]
}

export function buildChecklist(input: ChecklistInput): ChecklistResult {
  const faltam: ChecklistItem[] = []
  const atencao: ChecklistItem[] = []
  const ok: string[] = []
  const missing = (item: string, detalhe: string): number => faltam.push({ item, detalhe })
  const warn = (item: string, detalhe: string): number => atencao.push({ item, detalhe })

  if (input.cnpjPrestador === undefined) {
    missing('CNPJ do prestador', 'Informe o CNPJ do prestador (14 caracteres). Tem de ser o mesmo do certificado A1.')
  } else if (!isCnpjValid(input.cnpjPrestador)) {
    missing('CNPJ do prestador', 'CNPJ com dígito verificador inválido.')
  } else {
    ok.push('CNPJ do prestador válido')
  }

  if (input.certificadoA1Disponivel !== true) {
    missing(
      'Certificado A1',
      'Certificado e-CNPJ A1 (.pfx) do prestador, em base64, e a senha. Nunca os envie a esta ferramenta.',
    )
  } else if (input.certificadoCnpjConfere !== true) {
    missing(
      'Certificado do mesmo CNPJ',
      'testConnection() recusa o certificado cujo CN não contém o CNPJ configurado. Confirme que o A1 é do prestador.',
    )
  } else {
    ok.push('Certificado A1 do CNPJ do prestador')
  }

  if (input.codigoMunicipioEmissor === undefined || !/^\d{7}$/.test(input.codigoMunicipioEmissor)) {
    missing('Município emissor', 'Código IBGE de 7 dígitos em config.codigoMunicipioEmissor.')
  } else {
    ok.push('Código IBGE do município com 7 dígitos')
  }
  if (input.municipioAderenteAoEmissorNacional !== true) {
    missing(
      'Município aderente ao Emissor Nacional',
      'O SDK não consegue verificar. Confirme na prefeitura/Portal da NFS-e que o município usa o Emissor Nacional; senão o caminho é ABRASF ou o provedor municipal.',
    )
  } else {
    ok.push('Município aderente ao Emissor Nacional (declarado pelo usuário, não verificado)')
  }

  if (input.codigoTributacaoNacional === undefined || !/^\d{6}$/.test(input.codigoTributacaoNacional)) {
    missing(
      'cTribNac',
      'Código de tributação nacional de 6 dígitos (servico.codigoTributacaoNacional). Não é CNAE. Confirme na tabela do serviço com o contador.',
    )
  } else {
    ok.push('cTribNac com 6 dígitos')
  }

  const reforma = input.camposReformaTributaria ?? input.environment !== 'producao'
  if (input.codigoNbs !== undefined && !/^\d{9}$/.test(input.codigoNbs)) {
    missing('NBS', 'servico.codigoNbs deve ter 9 dígitos, sem pontos.')
  } else if (input.codigoNbs === undefined && reforma) {
    missing(
      'NBS',
      'Com a reforma tributária ligada (padrão em homologação, leiaute 1.02) o cNBS é obrigatório: a Sefin recusa com E0322 (medido na produção restrita) e o SDK recusa antes de enviar.',
    )
  } else if (input.codigoNbs === undefined) {
    warn(
      'NBS',
      'Em produção com camposReformaTributaria desligado o cNBS não vai no XML; tenha-o à mão para quando o esquema mudar.',
    )
  } else {
    ok.push('NBS com 9 dígitos')
  }

  if (reforma && input.ibscbs !== false) {
    const ibs = input.ibscbs ?? {}
    const problems = [
      ['indicadorFinal', 'indFinal', /^[01]$/, "'0' ou '1'"],
      ['indicadorOperacao', 'cIndOp', /^\d{6}$/, '6 dígitos'],
      ['cst', 'CST', /^\d{3}$/, '3 dígitos'],
      ['classificacaoTributaria', 'cClassTrib', /^\d{6}$/, '6 dígitos'],
    ] as const
    const wrong = problems
      .filter(([key, , pattern]) => !pattern.test(ibs[key] ?? ''))
      .map(([key, tag, , format]) => `ibscbs.${key} (${tag}, ${format})`)
    if (wrong.length > 0) {
      missing(
        'IBS/CBS',
        `Com a reforma ligada o SDK não tem padrão para o grupo IBSCBS: informe ${wrong.join(', ')}. São decisão do contador; ` +
          'para não enviar o grupo, ibscbs: false.',
      )
    } else {
      ok.push('IBS/CBS com indFinal, cIndOp, CST e cClassTrib no formato')
    }
  }

  if (input.opcaoSimplesNacional === undefined) {
    missing('Regime (opSimpNac)', "config.opcaoSimplesNacional: '1' não optante, '2' MEI, '3' optante ME/EPP.")
  } else {
    ok.push(`opSimpNac = ${input.opcaoSimplesNacional}`)
    if (input.opcaoSimplesNacional === '3' && input.regimeApuracaoSimples === undefined) {
      warn(
        'regApTribSN',
        "Optante ME/EPP: o SDK aceita sem regimeApuracaoSimples, mas o tipo documenta '1', '2' ou '3'. Confirme com o contador se o município exige.",
      )
    }
  }

  if (input.serieDps !== undefined && !/^\d{1,5}$/.test(input.serieDps.replace(/^0+(?=\d)/, ''))) {
    missing('Série da DPS', 'serieDps com 1 a 5 dígitos.')
  }
  if (input.numeracaoDpsControlada !== true) {
    missing(
      'Numeração da DPS',
      'O SDK não guarda contador. Quem chama persiste o número por série e prestador, ou deriva de uma chave de idempotência com deriveNfseNacionalDpsNumber(seed). Reenviar o mesmo número/série é o que torna o reenvio idempotente.',
    )
  } else {
    ok.push('Numeração da DPS sob controle de quem chama')
  }

  if (input.tomadorDocumento === undefined || input.tomadorDocumento.trim() === '') {
    missing(
      'Tomador com CPF ou CNPJ',
      'O SDK não emite para tomador não identificado: tomador.documento vazio lança erro. Colete o CPF/CNPJ do tomador.',
    )
  } else {
    const tomador = validateTaxId(input.tomadorDocumento)
    if (!tomador.valid || !tomador.acceptedAsNfseNacionalTomador) {
      missing(
        'Tomador com CPF ou CNPJ',
        tomador.reason ?? 'Documento deve ser só dígitos (CNPJ alfanumérico não passa pelo tomador do SDK).',
      )
    } else {
      ok.push(`Tomador ${tomador.kind.toUpperCase()} válido`)
    }
  }
  if (input.tomadorNome === undefined || input.tomadorNome.trim() === '')
    missing('Nome do tomador', 'tomador.nome é obrigatório.')

  if (input.valorServico === undefined) missing('Valor do serviço', 'servico.valor em reais, com até 2 casas.')
  if (input.descricaoServico === undefined || input.descricaoServico.trim() === '') {
    missing('Descrição do serviço', 'servico.descricao de 1 a 2000 caracteres.')
  }

  if (input.caso === 'hospedagem') {
    warn(
      'Receita de hospedagem',
      "Exemplo verificado no SDK: opSimpNac '3', cTribNac '090101', NBS '101010100' geram DPS bem formada. Confirme os códigos para o município com o contador; o SDK só confere formato.",
    )
  }
  if (input.environment === 'producao') {
    warn('Produção', 'Valor fiscal real. Valide tudo em homologação (produção restrita) antes e não teste em produção.')
  }

  return { pronto: faltam.length === 0, faltam, atencao, ok }
}
