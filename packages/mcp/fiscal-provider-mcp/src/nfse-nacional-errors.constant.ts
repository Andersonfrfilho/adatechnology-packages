/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Catálogo de erros da NFS-e Nacional.
 *
 * Duas fontes, e a diferença importa para quem decide o que fazer:
 * - `sdk`: o código sai do próprio `@adatechnology/fiscal-provider`, lido no fonte.
 * - `medido`: código observado de verdade na produção restrita da Sefin Nacional (dez/2026), com a causa
 *   isolada por tentativa. Não é o manual oficial, mas não é palpite.
 * - `terceiros`: códigos E**** vistos em guias de terceiros. NÃO são oficiais: o Swagger e o manual
 *   do Sistema Nacional só abrem com certificado (mTLS) e nenhum deles foi lido. Tratar como pista, não como verdade.
 */

export type ErrorSource = 'sdk' | 'medido' | 'terceiros'

export type NfseNacionalErrorEntry = {
  readonly code: string
  readonly source: ErrorSource
  readonly meaning: string
  readonly action: string
  /** A nota pode ter sido emitida mesmo com este erro: reconciliar antes de reenviar. */
  readonly mayHaveIssued: boolean
}

export const SOURCE_LABEL: Readonly<Record<ErrorSource, string>> = Object.freeze({
  sdk: 'SDK (verificado no código do @adatechnology/fiscal-provider)',
  medido: 'Medido na produção restrita da Sefin Nacional (dez/2026) — não é o manual oficial, mas foi reproduzido',
  terceiros: 'Guia de terceiros — NÃO OFICIAL, não confirmado no manual do Sistema Nacional',
})

export const NFSE_NACIONAL_ERRORS: readonly NfseNacionalErrorEntry[] = Object.freeze([
  {
    code: 'E0004',
    source: 'terceiros',
    meaning: 'O Id do infDPS diverge dos campos da DPS (município, tipo de inscrição, CNPJ, série, número).',
    action:
      'Não edite o XML depois de montar: gere a DPS de novo pelo buildNfseNacionalDps, que calcula o Id (45 caracteres) dos mesmos campos.',
    mayHaveIssued: false,
  },
  {
    code: 'E0006',
    source: 'terceiros',
    meaning: 'tpAmb da DPS não bate com o ambiente do endpoint.',
    action:
      'Confira config.environment e config.baseUrl: homologação = tpAmb 2 na produção restrita; produção = tpAmb 1.',
    mayHaveIssued: false,
  },
  {
    code: 'E0008',
    source: 'terceiros',
    meaning: 'dhEmi posterior ao instante de processamento (relógio adiantado ou dataEmissao no futuro).',
    action: 'Não fixe dataEmissao no futuro e confira o relógio do servidor; o padrão do SDK é o instante da chamada.',
    mayHaveIssued: false,
  },
  {
    code: 'E0014',
    source: 'terceiros',
    meaning: 'A DPS já foi convertida em NFS-e (mesmo Id enviado antes).',
    action:
      'Não renumere. Consulte a nota pela chave de acesso e adote-a. isAmbiguousNfseNacionalFailure devolve true para E0014 pelo código (fiscal-provider >= 0.10). Sem a chave de acesso guardada não há como consultar por estas funções (a consulta é por chave).',
    mayHaveIssued: true,
  },
  {
    code: 'E0015',
    source: 'terceiros',
    meaning: 'dCompet posterior a dhEmi.',
    action:
      'A competência não pode ser depois da emissão; use dataCompetencia <= data de emissão (o padrão é a data de emissão).',
    mayHaveIssued: false,
  },
  {
    code: 'E0310',
    source: 'terceiros',
    meaning: 'Foi enviado um CNAE no lugar do cTribNac.',
    action:
      'servico.codigoTributacaoNacional é o código de tributação nacional de 6 dígitos (ex.: 090101), não o CNAE.',
    mayHaveIssued: false,
  },
  {
    code: 'E0316',
    source: 'medido',
    meaning: 'NBS (cNBS) inexistente na tabela (medido com 101010100).',
    action:
      'O SDK só confere os 9 dígitos. Use um NBS que exista na tabela e corresponda à atividade; a escolha é do contador.',
    mayHaveIssued: false,
  },
  {
    code: 'E0322',
    source: 'medido',
    meaning: 'cNBS obrigatório quando há IBS/CBS na DPS (medido no leiaute 1.02 com o grupo IBSCBS).',
    action:
      'Informe servico.codigoNbs (9 dígitos). No leiaute 1.02 com IBSCBS o SDK (>= 0.10) já recusa antes de enviar.',
    mayHaveIssued: false,
  },
  {
    code: 'E1235',
    source: 'medido',
    meaning:
      'Falha de esquema (XSD). Medido na produção restrita: versao="1.00" e "1.01" no <DPS> são recusadas pelo padrão TVerNFSe; "1.02" é aceita. Também ocorre com elemento desconhecido (ex.: finNFSe numa produção que valida 1.00, segundo comentário do SDK).',
    action:
      'Em homologação use layoutVersion 1.02 (padrão do fiscal-provider >= 0.10). Em produção o padrão continua 1.00 sem os campos da reforma; a versão que a produção real aceita hoje não foi medida.',
    mayHaveIssued: false,
  },
  {
    code: 'FISCAL_VALIDATION_ERROR',
    source: 'sdk',
    meaning:
      'O SDK recusou a entrada antes de enviar (ex.: tomador.documento fora de 11/14 dígitos, cTribNac fora de 6 dígitos, justificativa fora de 15–255, ' +
      'ou grupo IBS/CBS incompleto: com a reforma ligada, ibscbs.indicadorFinal, ibscbs.indicadorOperacao, ibscbs.cst e ibscbs.classificacaoTributaria ' +
      'não têm padrão desde o fiscal-provider 0.11).',
    action:
      'Leia a mensagem: ela nomeia o campo. Nada foi enviado ao governo; corrija e chame de novo. Para IBS/CBS, peça os códigos ao contador ' +
      '(não use 070101/000001 por costume: 070101 é transporte de carga) ou passe ibscbs: false para omitir o grupo.',
    mayHaveIssued: false,
  },
  {
    code: 'MISSING_NFSE_NACIONAL_DATA',
    source: 'sdk',
    meaning: 'emit() foi chamado sem nfseNacionalData.',
    action: 'Passe os dados da DPS em params.nfseNacionalData.',
    mayHaveIssued: false,
  },
  {
    code: 'CERT_LOAD_ERROR',
    source: 'sdk',
    meaning: 'O PFX não abriu (senha errada, arquivo corrompido, sem chave privada ou certificado).',
    action: 'Confira o base64 do .pfx e a senha. Nunca registre nenhum dos dois em log.',
    mayHaveIssued: false,
  },
  {
    code: 'INVALID_RESPONSE',
    source: 'sdk',
    meaning: 'O Sistema Nacional respondeu com um XML compactado ilegível.',
    action: 'A nota pode ter sido emitida: reconcilie com consult() antes de reenviar.',
    mayHaveIssued: true,
  },
])

/** `HTTP_<status>`: a API respondeu sem corpo de erro reconhecido; o SDK usa o status como código. */
export function describeHttpCode(code: string): NfseNacionalErrorEntry | undefined {
  const status = /^HTTP_(\d{3})$/.exec(code)?.[1]
  if (status === undefined) return undefined

  const isServerError = status.startsWith('5')
  return {
    code,
    source: 'sdk',
    meaning: isServerError
      ? `HTTP ${status} sem corpo de erro: falha do lado do Sistema Nacional ou da rede no meio da chamada.`
      : `HTTP ${status} sem lista de erros reconhecida no corpo.`,
    action: isServerError
      ? 'Falha ambígua: a nota pode ter nascido. Reenvie a MESMA DPS (mesmo número e série) ou consulte antes; nunca gere outro número.'
      : 'Leia errorMessage (o SDK trunca o corpo em 500 caracteres) e corrija a entrada.',
    mayHaveIssued: isServerError,
  }
}

/** Extrai o primeiro código reconhecível de um texto livre (`[E0014] ...`, `HTTP_503`, `E1235`). */
export function extractErrorCode(text: string): string | undefined {
  const trimmed = text.trim()
  const known = NFSE_NACIONAL_ERRORS.find((entry) => entry.code === trimmed.toUpperCase())
  if (known !== undefined) return known.code
  return (
    /\bE\d{4}\b/i.exec(trimmed)?.[0]?.toUpperCase() ??
    /\bHTTP_\d{3}\b/i.exec(trimmed)?.[0]?.toUpperCase() ??
    NFSE_NACIONAL_ERRORS.find((entry) => trimmed.toUpperCase().includes(entry.code))?.code
  )
}

export function findError(text: string): NfseNacionalErrorEntry | undefined {
  const code = extractErrorCode(text)
  if (code === undefined) return undefined
  return NFSE_NACIONAL_ERRORS.find((entry) => entry.code === code) ?? describeHttpCode(code)
}
