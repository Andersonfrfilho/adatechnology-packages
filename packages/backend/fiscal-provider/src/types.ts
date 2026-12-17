export const FiscalModel = {
  NFCE: 'nfce',
  NFE: 'nfe',
  SAT: 'sat',
  NFSE: 'nfse',
  NFSE_NOTARP: 'nfse-notarp',
  NFSE_NACIONAL: 'nfse-nacional',
  CTE: 'cte',
  MDFE: 'mdfe',
  NFE_DISTRIBUICAO: 'nfe-distribuicao',
} as const
export type FiscalModel = (typeof FiscalModel)[keyof typeof FiscalModel]

export const FiscalEnvironment = {
  HOMOLOGACAO: 'homologacao',
  PRODUCAO: 'producao',
} as const
export type FiscalEnvironment = (typeof FiscalEnvironment)[keyof typeof FiscalEnvironment]

export const PaymentMethod = {
  PIX: 'pix',
  CARD_CREDIT: 'card_credit',
  CARD_DEBIT: 'card_debit',
  CASH: 'cash',
  VOUCHER: 'voucher',
} as const
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod]

export type FiscalConfigBase = {
  readonly model: FiscalModel
  /** 'homologacao' para testes | 'producao' para uso real */
  readonly environment: FiscalEnvironment
  /** CNPJ sem formatação — exatamente como está no certificado A1 */
  readonly cnpj: string
  /**
   * Inscrição Estadual do emitente.
   * - String de dígitos sem pontos/traços (ex: '110042490114' para SP).
   * - Passe string vazia '' para gerar <IE>ISENTO</IE> (Simples Nacional sem IE estadual).
   */
  readonly inscricaoEstadual: string
  readonly razaoSocial: string
  /** Sigla da UF do emitente — ex: 'SP', 'MG', 'RJ' */
  readonly uf: string
  readonly municipio: string
  readonly cep: string
  readonly logradouro: string
  readonly numero: string
  readonly bairro: string
  readonly complemento?: string
  /**
   * Código de Regime Tributário:
   * - '1' = Simples Nacional
   * - '2' = Simples Nacional — excesso de sublimite de receita bruta
   * - '3' = Regime Normal (Lucro Real / Lucro Presumido)
   */
  readonly crt: '1' | '2' | '3'
}

export type NfceConfig = FiscalConfigBase & {
  readonly model: 'nfce'
  /** Certificado A1 em base64 — gerado com: base64 -i certificado.pfx */
  readonly certificadoBase64: string
  readonly certificadoSenha: string
  /**
   * Série da NFC-e/NF-e — sem zeros à esquerda (SEFAZ rejeita '001').
   * Use '1', '2', etc.
   */
  readonly serie: string
  readonly numeroNf: number
  /** Código IBGE de 7 dígitos do município do emitente — ex: '3550308' (São Paulo) */
  readonly codigoMunicipio: string
  readonly telefone?: string
  /** ID do CSC (Código de Segurança do Contribuinte) — obtido no portal SEFAZ do estado */
  readonly cscId: string
  /** Token CSC — obtido no portal SEFAZ do estado junto com cscId */
  readonly cscToken: string
  /**
   * Reforma Tributária (NT 2025.002) — sobrescreve os defaults de transição do grupo IBS/CBS.
   * Deixe indefinido para usar CST 000 e as alíquotas simbólicas da fase de teste (IBS 0,1% / CBS 0,9%).
   */
  readonly ibsCbs?: {
    readonly cst?: string
    readonly classTrib?: string
    readonly pIbsUf?: number
    readonly pIbsMun?: number
    readonly pCbs?: number
  }
}

export type SatConfig = FiscalConfigBase & {
  readonly model: 'sat'
  /** URL do middleware SAT rodando localmente — ex: 'http://localhost:8080/sat' */
  readonly satUrl: string
  readonly activationCode: string
  readonly signatureAC: string
}

export type NfeDestinatario = {
  /** CNPJ do destinatário — use para operações B2B (pessoa jurídica) */
  readonly cnpj?: string
  /** CPF do destinatário — use para operações B2C (consumidor final) */
  readonly cpf?: string
  /**
   * Razão social ou nome do destinatário.
   * Em ambiente de homologação, o builder substitui automaticamente pelo nome
   * obrigatório do SEFAZ ('NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO...').
   * Em produção, use o nome real.
   */
  readonly xNome: string
  /** Código IBGE de 7 dígitos do município do destinatário */
  readonly codigoMunicipio: string
  readonly cep: string
  readonly logradouro: string
  readonly numero: string
  readonly complemento?: string
  readonly bairro: string
  readonly municipio: string
  /** Sigla da UF do destinatário — ex: 'SP' */
  readonly uf: string
  readonly telefone?: string
  readonly email?: string
  readonly inscricaoEstadual?: string
  /**
   * Indicador da IE do destinatário:
   * - '1' = Contribuinte ICMS (tem IE — obrigatório informar inscricaoEstadual)
   * - '2' = Contribuinte isento de inscrição no ICMS
   * - '9' = Não contribuinte (consumidor final com CPF — use sempre '9' para PF)
   */
  readonly indicadorIe: '1' | '2' | '9'
}

export type NfeData = {
  readonly destinatario: NfeDestinatario
  /** Descrição da operação — ex: 'Venda de mercadoria'. Padrão: 'Venda de mercadoria' */
  readonly naturezaOperacao?: string
  /**
   * Finalidade da NF-e:
   * - '1' = NF-e normal (padrão)
   * - '2' = NF-e complementar
   * - '3' = NF-e de ajuste
   * - '4' = Devolução de mercadoria
   */
  readonly finalidade?: '1' | '2' | '3' | '4'
  /**
   * Destino da operação (calculado automaticamente quando omitido):
   * - '1' = Operação interna (emitente e destinatário na mesma UF)
   * - '2' = Operação interestadual
   * - '3' = Operação com exterior
   */
  readonly destinoOperacao?: '1' | '2' | '3'
  /**
   * Indicador de operação com consumidor final:
   * - '0' = Normal (operação B2B)
   * - '1' = Consumidor final (operação B2C — padrão quando há CPF)
   */
  readonly indFinal?: '0' | '1'
  /** Informações adicionais que aparecem no DANFE */
  readonly informacoesAdicionais?: string
}

export type NfseData = {
  readonly discriminacao: string
  readonly competencia: string
  readonly tomadorCnpj?: string
  readonly tomadorCpf?: string
  readonly tomadorRazaoSocial?: string
  readonly tomadorEmail?: string
  readonly tomadorInscricaoMunicipal?: string
  readonly nfseSubstituida?: string
}

export type NfeConfig = FiscalConfigBase & {
  readonly model: 'nfe'
  /** Certificado A1 em base64 — gerado com: base64 -i certificado.pfx */
  readonly certificadoBase64: string
  readonly certificadoSenha: string
  /**
   * Série da NF-e — sem zeros à esquerda (SEFAZ rejeita '001', use '1').
   * Série 1 é a padrão para a maioria dos emitentes.
   */
  readonly serie: string
  readonly numeroNf: number
  /** Código IBGE de 7 dígitos do município do emitente — ex: '3543402' (Ribeirão Preto) */
  readonly codigoMunicipio: string
  readonly telefone?: string
}

export type NfseConfig = FiscalConfigBase & {
  readonly model: 'nfse'
  readonly certificadoBase64: string
  readonly certificadoSenha: string
  /** URL do webservice ABRASF do município — consulte a prefeitura ou portal ISS municipal */
  readonly webserviceUrl: string
  readonly inscricaoMunicipal: string
  readonly codigoMunicipio: string
  /** Código do serviço conforme lista da LC 116/2003 — ex: '0105' */
  readonly codigoServico: string
  /** Alíquota ISS em decimal — ex: 5.0 para 5% */
  readonly aliquotaIss: number
  readonly issRetido: boolean
}

export type NotaRpConfig = {
  readonly model: 'nfse-notarp'
  readonly environment: FiscalEnvironment
  readonly cnpj: string
  readonly razaoSocial: string
  readonly inscricaoMunicipal: string
  readonly apiToken: string
  readonly baseUrl?: string // padrão https://www.notarp.com.br — trocar para v2 quando RP for suportado
}

export type NotaRpTomador = {
  readonly documento?: string // CNPJ ou CPF sem formatação
  readonly nome?: string
  readonly email?: string
  readonly telefone?: string
  readonly pais?: string // padrão 'BR'
  readonly cep?: string
  readonly estado?: string
  readonly cidade?: string
  readonly bairro?: string
  readonly endereco?: string
  readonly numero?: string
}

export type NotaRpNfseData = {
  readonly descricao: string
  readonly valorTotal: number
  readonly codigoTributacaoNacional: string // ex: '0105'
  readonly codigoTributacaoMunicipal: string // ex: '010501'
  readonly codigoNbs: string // ex: '1.0501'
  readonly dataCompetencia: string // DD/MM/YYYY
  readonly municipio: string // código IBGE 7 dígitos
  readonly aliquotaIssqn: number
  readonly incidenciaIssqn?: string // padrão 'operacao_tributavel'
  readonly issqnRetido?: boolean
  readonly regimeEspecialTributacao?: string // padrão 'nenhum'
  readonly informacoesComplementares?: string
  readonly descontoIncondicionado?: number
  readonly descontoCondicionado?: number
  readonly cstPisCofins?: string // padrão 'aliquota_basica'
  readonly aliquotaPis?: number // padrão 0.65
  readonly aliquotaCofins?: number // padrão 3.00
  readonly pisRetido?: boolean
  readonly cofinsRetido?: boolean
  readonly aliquotaSimplesNacional?: number
  readonly ibscbs?: {
    readonly cst: string
    readonly classtrib: string
    readonly indop: string
  }
  readonly tomador?: NotaRpTomador
  readonly hashPedido?: string // chave de idempotência
  readonly webhookUrl?: string
  readonly enviarEmail?: boolean
}

// ─── NFS-e Nacional — emissão direta pela API Sefin Nacional (gov.br/nfse), sem intermediário ──────

/** Versões do leiaute da DPS que o SDK sabe montar (o corpo é o mesmo; muda o atributo `versao`). */
export type NfseNacionalLayoutVersion = '1.00' | '1.01' | '1.02'

/**
 * Config do emissor nacional. Autocontida: nada aqui depende de banco, fila ou do app que chama —
 * certificado, prestador e regime entram por parâmetro.
 */
export type NfseNacionalConfig = {
  readonly model: 'nfse-nacional'
  /** 'homologacao' usa a produção restrita do Sistema Nacional (sem valor fiscal). */
  readonly environment: FiscalEnvironment
  /** CNPJ do prestador, igual ao do certificado A1 (14 caracteres). */
  readonly cnpj: string
  /** Certificado A1 (.pfx) em base64 e a senha. */
  readonly certificadoBase64: string
  readonly certificadoSenha: string
  /** Código IBGE (7 dígitos) do município emissor/competência do prestador — ex.: '3543402' (Ribeirão Preto). */
  readonly codigoMunicipioEmissor: string
  /** opSimpNac: '1' não optante · '2' MEI · '3' optante ME/EPP. */
  readonly opcaoSimplesNacional: '1' | '2' | '3'
  /** regApTribSN (só para ME/EPP): '1' tributos federais e municipal pelo SN · '2' federais pelo SN e ISSQN fora · '3' todos fora. */
  readonly regimeApuracaoSimples?: '1' | '2' | '3'
  /** regEspTrib: '0' nenhum (padrão) … '9' outros (ver Anexo I). */
  readonly regimeEspecialTributacao?: string
  /**
   * Inclui os campos da reforma tributária no DPS (`finNFSe`, `indDest` e o grupo `IBSCBS`). A produção
   * restrita aceita (no leiaute 1.02); a produção real ainda valida pelo esquema anterior e recusa o DPS
   * com `E1235` ("invalid child element 'finNFSe'"). Padrão: `true` em homologação e `false` em produção,
   * e `true` com `layoutVersion` 1.01 ou 1.02 explícito.
   */
  readonly camposReformaTributaria?: boolean
  /**
   * Versão do leiaute da DPS (atributo `versao` da raiz, fora do `infDPS` assinado).
   * - `'1.02'`: padrão em **homologação**. Medido na produção restrita (dez/2026): `1.00` e `1.01` são
   *   recusadas com `E1235` (padrão `TVerNFSe`) e `1.02` é aceita. Com o grupo `IBSCBS`, exige `codigoNbs`
   *   (a Sefin recusa com `E0322`; o SDK recusa antes de enviar).
   * - `'1.01'`: padrão em produção só quando `camposReformaTributaria` é `true` (comportamento anterior).
   * - `'1.00'`: padrão em **produção** (esquema sem os campos da reforma; não aceita `camposReformaTributaria`).
   * Omitido: o padrão acima, que mantém a produção igual à versão anterior do SDK.
   */
  readonly layoutVersion?: NfseNacionalLayoutVersion
  /** Série da DPS (1 a 5 dígitos, sem zeros à esquerda). Padrão '1'. */
  readonly serieDps?: string
  /** Versão do aplicativo emissor (`verAplic`). */
  readonly versaoAplicativo?: string
  /** Sobrescreve a origem da API (testes/proxy). Sem barra no fim. */
  readonly baseUrl?: string
  readonly timeoutMs?: number
}

export type NfseNacionalEndereco = {
  /** Código IBGE do município (7 dígitos). */
  readonly codigoMunicipio: string
  readonly cep: string
  readonly logradouro: string
  readonly numero: string
  readonly bairro: string
  readonly complemento?: string
}

export type NfseNacionalTomador = {
  /** CNPJ ou CPF, com ou sem pontuação. */
  readonly documento: string
  readonly nome: string
  readonly endereco?: NfseNacionalEndereco
  readonly email?: string
  readonly telefone?: string
}

export type NfseNacionalData = {
  /**
   * Número da DPS (até 15 dígitos), único por série e prestador. Quem chama controla a numeração:
   * reenviar o mesmo número com a mesma série é a idempotência (a API recusa a duplicata).
   */
  readonly numeroDps: number | string
  /** Competência `AAAA-MM-DD`. Padrão: hoje (Brasília). */
  readonly dataCompetencia?: string
  /** Instante da emissão da DPS. Padrão: agora. */
  readonly dataEmissao?: Date
  readonly tomador: NfseNacionalTomador
  readonly servico: {
    /** Código de tributação nacional (6 dígitos) — ex.: '160201'. */
    readonly codigoTributacaoNacional: string
    /** Código de tributação municipal, quando o município exige. */
    readonly codigoTributacaoMunicipal?: string
    /** NBS (9 dígitos, sem pontos) — ex.: '105011900'. */
    readonly codigoNbs?: string
    readonly descricao: string
    /** Município (IBGE) onde o serviço foi prestado. */
    readonly codigoMunicipioPrestacao: string
    /** Valor do serviço (reais). */
    readonly valor: number | string
  }
  /**
   * ISSQN. Padrão `{ tipo: '1', retido: false }` (operação tributável, não retido). Para ME/EPP no
   * Simples a alíquota não vai; para outros regimes informe `aliquota` (percentual, ex. 3).
   */
  readonly issqn?: {
    readonly tipo?: '1' | '2' | '3' | '4'
    readonly retido?: boolean
    readonly aliquota?: number | string
  }
  /** `pTotTribSN`: alíquota aproximada do Simples (%). Padrão 4.50. */
  readonly percentualTributosSimples?: number | string
  /**
   * IBS/CBS (leiaute 1.01/1.02, com `camposReformaTributaria`). `false` omite o grupo. **Sem padrão**: com a
   * reforma ligada e o grupo enviado, os quatro campos são obrigatórios (decisão fiscal de quem emite) e o
   * SDK recusa antes de enviar (`FISCAL_VALIDATION_ERROR`, `field: 'ibscbs.<campo>'`). Formato: `indicadorFinal`
   * '0'|'1', `indicadorOperacao` (cIndOp) 6 dígitos, `cst` 3 dígitos, `classificacaoTributaria` (cClassTrib) 6 dígitos.
   * Os tipos seguem opcionais para não quebrar quem só emite sem a reforma (1.00).
   */
  readonly ibscbs?:
    | false
    | {
        readonly indicadorFinal?: '0' | '1'
        readonly indicadorOperacao?: string
        readonly cst?: string
        readonly classificacaoTributaria?: string
      }
}

// ─── CT-e — Conhecimento de Transporte Eletrônico (modelo 57) ────────────────

export const CteModal = {
  RODOVIARIO: '01',
  AEREO: '02',
  AQUAVIARIO: '03',
  FERROVIARIO: '04',
  DUTOVIARIO: '05',
} as const
export type CteModal = (typeof CteModal)[keyof typeof CteModal]

export const CteTipoServico = {
  NORMAL: '0',
  SUBCONTRATACAO: '1',
  REDESPACHO: '2',
  REDESPACHO_INTERMEDIARIO: '3',
  SEM_DESEMPENHO: '4',
} as const
export type CteTipoServico = (typeof CteTipoServico)[keyof typeof CteTipoServico]

export const CteTomador = {
  REMETENTE: '0',
  EXPEDIDOR: '1',
  RECEBEDOR: '2',
  DESTINATARIO: '3',
} as const
export type CteTomador = (typeof CteTomador)[keyof typeof CteTomador]

export type CteParticipante = {
  readonly cnpj?: string
  readonly cpf?: string
  readonly ie?: string
  readonly xNome: string
  readonly xFant?: string
  readonly xLgr: string
  readonly nro: string
  readonly xCpl?: string
  readonly xBairro: string
  readonly cMun: string
  readonly xMun: string
  readonly uf: string
  readonly cep?: string
  /** Código BACEN do país — padrão '1058' (Brasil) */
  readonly cPais?: string
  /** Nome do país — padrão 'Brasil' */
  readonly xPais?: string
  readonly fone?: string
  readonly email?: string
}

export type CteMunicipio = {
  readonly codigo: string
  readonly nome: string
  readonly uf: string
}

/** Componente de custo do frete (ex: frete, pedágio, despacho) */
export type CteComponenteValor = {
  readonly xNome: string
  readonly vComp: number
}

/** Quantidade de carga transportada */
export type CteQuantidadeCarga = {
  /** '00'=m3, '01'=kg, '02'=ton, '03'=unidade, '04'=litros */
  readonly cUnid: '00' | '01' | '02' | '03' | '04'
  readonly tpMed: string
  readonly qCarga: number
}

/** NF-e vinculada ao CT-e */
export type CteDocumentoNfe = {
  readonly tipo: 'nfe'
  readonly chave: string
  readonly pin?: string
  /** Data prevista de entrega da NF-e referenciada — AAAA-MM-DD */
  readonly dPrev?: string
  /** Informações de produto perigoso */
  readonly peri?: ReadonlyArray<{
    readonly nONU: string
    readonly xNomeAE: string
    readonly xClaRisco: string
    readonly grEmb: string
    readonly qTotProd: string
    readonly qVolTipo: string
  }>
}

/** Outros documentos (nota manual, fatura, etc.) */
export type CteDocumentoOutro = {
  readonly tipo: 'outro'
  readonly tpDoc: '00' | '10' | '59' | '65' | '99'
  readonly descOutros?: string
  readonly numero?: string
  readonly valor?: number
  readonly data?: string
}

export type CteDocumento = CteDocumentoNfe | CteDocumentoOutro

// ─── Dados específicos por modal ──────────────────────────────────────────────

export type CteRodoviarioData = {
  readonly modal: '01'
  /** RNTRC — Registro Nacional de Transportadores Rodoviários de Cargas */
  readonly rntrc: string
  readonly veicTracao?: {
    readonly cInt?: string
    readonly placa: string
    readonly RENAVAM?: string
    readonly tara: number
    readonly capKG?: number
    readonly capM3?: number
    readonly tpProp: '0' | '1' | '2' | '3'
    readonly tpVeic: string
    readonly tpRod: string
    readonly tpCar: string
    readonly UF: string
  }
  readonly motoristas?: ReadonlyArray<{ readonly CPF: string; readonly xNome: string }>
  readonly CIOT?: string
  readonly contratante?: { readonly CNPJ?: string; readonly CPF?: string; readonly xNome: string }
}

export type CteAereoData = {
  readonly modal: '02'
  readonly nMinu: string
  readonly nOCA: string
  readonly dPrev: string
  readonly natCarga: { readonly xDime?: string; readonly cInfManu: readonly string[] }
  readonly tarifa: {
    readonly CL: 'G' | 'U'
    readonly cTar?: string
    readonly vTar: number
  }
  readonly peri?: ReadonlyArray<{
    readonly nONU: string
    readonly qTotProd: string
    readonly qVolTipo: string
  }>
}

export type CteAquaviarioData = {
  readonly modal: '03'
  readonly irin: string
  readonly tpNav: '0' | '1'
  readonly balsa?: ReadonlyArray<{
    readonly xBalsa: string
    readonly nViag?: string
    readonly cEmbar: string
    readonly xEmbar: string
  }>
  readonly detCont?: ReadonlyArray<{
    readonly nCont: string
    readonly lacre?: ReadonlyArray<{ readonly nLacre: string }>
    readonly infSucatan?: ReadonlyArray<{ readonly nSucatan: string }>
  }>
}

export type CteFerroviarioData = {
  readonly modal: '04'
  readonly tpTraf: '0' | '1' | '2' | '3'
  readonly ferrEmi?: {
    readonly CNPJ: string
    readonly cInt?: string
    readonly IE: string
    readonly xNome: string
    readonly fluxo: string
  }
  readonly vagao?: ReadonlyArray<{
    readonly serie: string
    readonly nVag: string
    readonly nSeq: number
    readonly TU: number
  }>
}

export type CteModalData = CteRodoviarioData | CteAereoData | CteAquaviarioData | CteFerroviarioData

export type CteIcms =
  | { readonly cst: '00'; readonly vBC: number; readonly pICMS: number; readonly vICMS: number }
  | {
      readonly cst: '20'
      readonly pRedBC: number
      readonly vBC: number
      readonly pICMS: number
      readonly vICMS: number
    }
  | { readonly cst: '40' | '41' | '51' }
  | { readonly cst: '60'; readonly vBCSTRet: number; readonly pICMSSTRet: number; readonly vICMSSTRet: number }
  | { readonly cst: '90'; readonly vBC?: number; readonly pICMS?: number; readonly vICMS?: number }

export type CteData = {
  readonly cfop: string
  readonly naturezaOperacao: string
  readonly tipoServico: CteTipoServico
  readonly municipioOrigem: CteMunicipio
  readonly municipioDestino: CteMunicipio
  readonly tomador: CteTomador
  readonly remetente: CteParticipante
  readonly destinatario: CteParticipante
  readonly expedidor?: CteParticipante
  readonly recebedor?: CteParticipante
  readonly valorTotalPrestacao: number
  readonly valorTotalReceber: number
  readonly componentesValor: readonly CteComponenteValor[]
  readonly icms: CteIcms
  readonly carga: {
    readonly vCarga: number
    readonly proPred: string
    readonly xOutCat?: string
    readonly quantidades: readonly CteQuantidadeCarga[]
    /** Valor da carga para efeito de averbação — normalmente o valor das NF-e referenciadas */
    readonly vCargaAverb?: number
  }
  readonly documentos: readonly CteDocumento[]
  readonly modal: CteModalData
  /** Recebedor retira no aeroporto/filial/porto/estação de destino? '0'=sim, '1'=não (padrão) */
  readonly retira?: '0' | '1'
  /** Detalhe do local de retirada — só faz sentido com retira='0' */
  readonly xDetRetira?: string
  /** Indicador de inscrição estadual do tomador: '1'=contribuinte, '2'=isento, '9'=não contribuinte (padrão) */
  readonly indIEToma?: '1' | '2' | '9'
  /** xEmi — identificação do operador que emitiu o CT-e, dentro do grupo compl */
  readonly funcionarioEmissor?: string
  readonly informacoesAdicionais?: string
  readonly observacoes?: string
}

/**
 * infRespTec (NT 2018.005) — responsável técnico pelo **sistema emissor**, ou seja, a
 * software house que desenvolveu o emissor, não o transportador que assina o CT-e.
 */
export type CteResponsavelTecnico = {
  /** CNPJ do desenvolvedor do sistema emissor — com ou sem máscara */
  readonly cnpj: string
  /** Nome da pessoa de contato técnico */
  readonly xContato: string
  readonly email: string
  /** Telefone do contato técnico — com ou sem máscara */
  readonly fone: string
}

export type CteConfig = FiscalConfigBase & {
  /** IBS/CBS do Simples (CRT 1), NT 2026.005. Alíquotas em percentual; padrão 0, CST 000, cClassTrib 000001. */
  readonly ibsCbsSimples?: {
    readonly cst?: string
    readonly cClassTrib?: string
    readonly pIbs?: number
    readonly pCbs?: number
  }
  readonly model: 'cte'
  readonly certificadoBase64: string
  readonly certificadoSenha: string
  readonly serie: string
  readonly numeroCte: number
  readonly codigoMunicipio: string
  /** Nome fantasia do emitente — xFant, opcional no leiaute */
  readonly nomeFantasia?: string
  /** RNTRC — Registro Nacional de Transportadores Rodoviários de Cargas */
  readonly rntrc: string
  readonly telefone?: string
  /** Deixe indefinido para emitir sem o grupo infRespTec. */
  readonly responsavelTecnico?: CteResponsavelTecnico
}

// ─── MDF-e — Manifesto Eletrônico de Documentos Fiscais (modelo 58) ───────────

/** tpEmit — quem está emitindo o manifesto */
export const MdfeTipoEmitente = {
  PRESTADOR_SERVICO: '1',
  CARGA_PROPRIA: '2',
  PRESTADOR_CTE_GLOBALIZADO: '3',
} as const
export type MdfeTipoEmitente = (typeof MdfeTipoEmitente)[keyof typeof MdfeTipoEmitente]

/** tpTransp — categoria do transportador perante a ANTT */
export const MdfeTipoTransportador = {
  ETC: '1',
  TAC: '2',
  CTC: '3',
} as const
export type MdfeTipoTransportador = (typeof MdfeTipoTransportador)[keyof typeof MdfeTipoTransportador]

/** tpCarga — natureza predominante da carga manifestada */
export const MdfeTipoCarga = {
  GRANEL_SOLIDO: '01',
  GRANEL_LIQUIDO: '02',
  FRIGORIFICADA: '03',
  CONTEINERIZADA: '04',
  CARGA_GERAL: '05',
  NEOGRANEL: '06',
  PERIGOSA_GRANEL_SOLIDO: '07',
  PERIGOSA_GRANEL_LIQUIDO: '08',
  PERIGOSA_FRIGORIFICADA: '09',
  PERIGOSA_CONTEINERIZADA: '10',
  PERIGOSA_CARGA_GERAL: '11',
  GRANEL_PRESSURIZADA: '12',
} as const
export type MdfeTipoCarga = (typeof MdfeTipoCarga)[keyof typeof MdfeTipoCarga]

/** cUnid — unidade de medida da quantidade total manifestada */
export const MdfeUnidadeCarga = {
  KG: '01',
  TONELADA: '02',
} as const
export type MdfeUnidadeCarga = (typeof MdfeUnidadeCarga)[keyof typeof MdfeUnidadeCarga]

/** tpRod — tipo de rodado do veículo de tração */
export const MdfeTipoRodado = {
  TRUCK: '01',
  TOCO: '02',
  CAVALO_MECANICO: '03',
  VAN: '04',
  UTILITARIO: '05',
  OUTROS: '06',
} as const
export type MdfeTipoRodado = (typeof MdfeTipoRodado)[keyof typeof MdfeTipoRodado]

/** tpCar — tipo de carroceria */
export const MdfeTipoCarroceria = {
  NAO_APLICAVEL: '00',
  ABERTA: '01',
  FECHADA_BAU: '02',
  GRANELERA: '03',
  PORTA_CONTAINER: '04',
  SIDER: '05',
} as const
export type MdfeTipoCarroceria = (typeof MdfeTipoCarroceria)[keyof typeof MdfeTipoCarroceria]

/** tpProp — vínculo do proprietário do veículo quando ele não é o emitente */
export const MdfeTipoProprietario = {
  TAC_AGREGADO: '0',
  TAC_INDEPENDENTE: '1',
  OUTROS: '2',
} as const
export type MdfeTipoProprietario = (typeof MdfeTipoProprietario)[keyof typeof MdfeTipoProprietario]

/** respSeg — 1=emitente do MDF-e, 2=responsável pela contratação do transporte */
export const MdfeResponsavelSeguro = {
  EMITENTE: '1',
  CONTRATANTE: '2',
} as const
export type MdfeResponsavelSeguro = (typeof MdfeResponsavelSeguro)[keyof typeof MdfeResponsavelSeguro]

export type MdfeMunicipioCarregamento = {
  /** Código IBGE de 7 dígitos */
  readonly codigo: string
  readonly nome: string
}

export type MdfeMunicipioDescarga = {
  /** Código IBGE de 7 dígitos */
  readonly codigo: string
  readonly nome: string
  /** Chaves de 44 dígitos dos CT-es descarregados neste município */
  readonly chavesCte?: readonly string[]
  /** Chaves de 44 dígitos das NF-es descarregadas neste município (carga própria) */
  readonly chavesNfe?: readonly string[]
  /** Chaves de 44 dígitos de MDF-es transportados (multimodal) */
  readonly chavesMdfe?: readonly string[]
}

export type MdfeCondutor = {
  readonly nome: string
  readonly cpf: string
}

export type MdfeProprietarioVeiculo = {
  readonly cnpj?: string
  readonly cpf?: string
  readonly rntrc: string
  readonly nome: string
  readonly inscricaoEstadual?: string
  readonly uf?: string
  readonly tipoProprietario: MdfeTipoProprietario
}

export type MdfeVeiculoTracao = {
  /** cInt — código interno de controle da frota */
  readonly codigoInterno?: string
  readonly placa: string
  readonly renavam?: string
  /** Tara em KG */
  readonly tara: number
  readonly capacidadeKg?: number
  readonly capacidadeM3?: number
  readonly tipoRodado: MdfeTipoRodado
  readonly tipoCarroceria: MdfeTipoCarroceria
  readonly uf?: string
  /** 1 a 10 condutores */
  readonly condutores: readonly MdfeCondutor[]
  /** Só quando o veículo não pertence ao emitente */
  readonly proprietario?: MdfeProprietarioVeiculo
}

export type MdfeVeiculoReboque = {
  readonly codigoInterno?: string
  readonly placa: string
  readonly renavam?: string
  readonly tara: number
  /** Obrigatório no reboque, diferente do veículo de tração */
  readonly capacidadeKg: number
  readonly capacidadeM3?: number
  readonly tipoCarroceria: MdfeTipoCarroceria
  readonly uf?: string
  readonly proprietario?: MdfeProprietarioVeiculo
}

/**
 * infLotacao — carregamento e descarregamento localizados por CEP ou por coordenada.
 * Informe o CEP ou o par latitude/longitude de cada ponta, não os dois.
 */
export type MdfeLotacao = {
  readonly cepCarregamento?: string
  readonly latitudeCarregamento?: number
  readonly longitudeCarregamento?: number
  readonly cepDescarregamento?: string
  readonly latitudeDescarregamento?: number
  readonly longitudeDescarregamento?: number
}

/** infContratante do modal rodoviário — informe CNPJ ou CPF, nunca os dois */
export type MdfeContratante = {
  readonly cnpj?: string
  readonly cpf?: string
}

/** tpComp — componente do valor da prestação do frete */
export const MdfeTipoComponentePagamento = {
  VALE_PEDAGIO: '01',
  IMPOSTOS_TAXAS_CONTRIBUICOES: '02',
  DESPESAS_BANCARIAS: '03',
  OUTROS: '99',
} as const
export type MdfeTipoComponentePagamento = (typeof MdfeTipoComponentePagamento)[keyof typeof MdfeTipoComponentePagamento]

/** indPag — 0=pagamento à vista, 1=a prazo */
export const MdfeIndicadorPagamento = {
  A_VISTA: '0',
  A_PRAZO: '1',
} as const
export type MdfeIndicadorPagamento = (typeof MdfeIndicadorPagamento)[keyof typeof MdfeIndicadorPagamento]

export type MdfeComponentePagamento = {
  readonly tipoComponente: MdfeTipoComponentePagamento
  readonly valor: number
  /** xComp — exigido quando tipoComponente='99' */
  readonly descricao?: string
}

export type MdfeParcelaPagamento = {
  readonly numero: number
  /** dVenc no formato AAAA-MM-DD */
  readonly vencimento: string
  readonly valor: number
}

/**
 * infBanc — informe a conta (banco + agência), o CNPJ da instituição de pagamento
 * ou a chave PIX, nunca mais de um.
 */
export type MdfeDadosBancarios = {
  readonly codigoBanco?: string
  readonly codigoAgencia?: string
  readonly cnpjInstituicaoPagamento?: string
  readonly pix?: string
}

/** infPag — pagamento do frete ao transportador; a SVRS rejeita com 302 quando falta em carga lotação */
export type MdfePagamento = {
  /** xNome do responsável pelo pagamento */
  readonly nome?: string
  /** CNPJ ou CPF do responsável — precisa ser um dos contratantes declarados */
  readonly cnpj?: string
  readonly cpf?: string
  readonly componentes: readonly MdfeComponentePagamento[]
  readonly valorContrato: number
  readonly indicadorPagamento: MdfeIndicadorPagamento
  /** Parcelas — exigidas quando indicadorPagamento='1' */
  readonly parcelas?: readonly MdfeParcelaPagamento[]
  /** infBanc é obrigatório no schema do modal, inclusive à vista */
  readonly dadosBancarios: MdfeDadosBancarios
}

export type MdfeSeguro = {
  readonly responsavel: MdfeResponsavelSeguro
  /** CNPJ/CPF do responsável — exigido quando responsavel='2' */
  readonly responsavelCnpj?: string
  readonly responsavelCpf?: string
  readonly seguradora?: { readonly nome: string; readonly cnpj: string }
  readonly apolice?: string
  readonly averbacoes?: readonly string[]
}

export type MdfeData = {
  readonly tipoEmitente: MdfeTipoEmitente
  readonly tipoTransportador?: MdfeTipoTransportador
  /** UF de início da prestação */
  readonly ufInicio: string
  /** UF de fim da prestação */
  readonly ufFim: string
  /** 1 a 50 municípios de carregamento */
  readonly municipiosCarregamento: readonly MdfeMunicipioCarregamento[]
  /** Até 25 UFs de percurso, sem repetir UFIni/UFFim */
  readonly ufsPercurso?: readonly string[]
  /** 1 a 1000 municípios de descarga, cada um com os documentos manifestados */
  readonly municipiosDescarga: readonly MdfeMunicipioDescarga[]
  readonly produtoPredominante?: {
    readonly tipoCarga: MdfeTipoCarga
    readonly descricao: string
    readonly ncm?: string
    /** Carga lotação — a SVRS rejeita com 726 quando a operação é lotação e o grupo não vem */
    readonly lotacao?: MdfeLotacao
  }
  readonly totais: {
    readonly vCarga: number
    readonly cUnid: MdfeUnidadeCarga
    readonly qCarga: number
  }
  /** RNTRC do transportador — obrigatório no modal rodoviário para tpEmit='1' */
  readonly rntrc?: string
  /** Contratantes do serviço de transporte — a SVRS rejeita com 578 quando a operação exige e não vêm */
  readonly contratantes?: readonly MdfeContratante[]
  /** Pagamentos do frete — a SVRS rejeita com 302 quando a operação é lotação e não vêm */
  readonly pagamentos?: readonly MdfePagamento[]
  readonly veiculoTracao: MdfeVeiculoTracao
  /** Até 3 reboques */
  readonly reboques?: readonly MdfeVeiculoReboque[]
  readonly lacres?: readonly string[]
  readonly seguro?: MdfeSeguro
  /** dhIniViagem no formato AAAA-MM-DDThh:mm:ss-03:00 */
  readonly dataInicioViagem?: string
  readonly informacoesAdicionais?: string
  readonly informacoesFisco?: string
}

export type MdfeConfig = FiscalConfigBase & {
  readonly model: 'mdfe'
  readonly certificadoBase64: string
  readonly certificadoSenha: string
  readonly serie: string
  readonly numeroMdfe: number
  readonly codigoMunicipio: string
  readonly telefone?: string
}

// ─── NF-e Distribuição DFe — consulta por CNPJ do interessado ─────────────────

export type NfeDistribuicaoConfig = {
  readonly model: 'nfe-distribuicao'
  readonly cnpj: string
  readonly uf: string
  readonly environment: FiscalEnvironment
  readonly certificadoBase64: string
  readonly certificadoSenha: string
}

/**
 * Item retornado pelo NF-e Distribuição DFe ou por importação de XML.
 * Cobre resumos (resNFe/resEvento), documentos completos (procNFe) e eventos (procEventoNFe).
 */
export type DfeItem = {
  /** NSU — Número Sequencial Único do DFe na SEFAZ Nacional. Vazio em importações por XML. */
  readonly nsu: string
  /** Schema do documento: 'resNFe', 'procNFe', 'resEvento', 'procEventoNFe', 'xml-import' */
  readonly schema: string
  /** XML comprimido em gzip+base64 — exatamente como a SEFAZ retorna. Vazio em importações. */
  readonly xmlComprimido: string
  /** XML descomprimido e decodificado (sempre presente em importações por XML) */
  readonly xmlDecoded?: string
  /** Chave de acesso de 44 dígitos */
  readonly chaveNfe?: string
  /** Modelo: '55' = NF-e, '65' = NFC-e */
  readonly mod?: string
  /** CNPJ do emitente */
  readonly emitenteCnpj?: string
  readonly emitenteNome?: string
  /** Valor total da NF-e */
  readonly valorTotal?: number
  readonly dataEmissao?: string
  /** cSitNFe: '1' = Uso autorizado, '2' = Cancelada, '3' = Denegada */
  readonly situacao?: string
  /** Código do tipo de evento — presente quando schema = resEvento ou procEventoNFe */
  readonly tipoEvento?: string
  /** Descrição do evento (ex: 'Cancelamento', 'Carta de Correção') */
  readonly descricaoEvento?: string
  /** Data/hora do evento */
  readonly dataEvento?: string
}

export type NfeXmlAddress = {
  readonly street?: string
  readonly number?: string
  readonly complement?: string
  readonly district?: string
  readonly cityCode?: string
  readonly city?: string
  readonly state?: string
  readonly postalCode?: string
  readonly countryCode?: string
  readonly country?: string
  readonly phone?: string
}

export type NfeXmlParty = {
  readonly taxId?: string
  readonly name?: string
  readonly tradeName?: string
  readonly stateRegistration?: string
  readonly email?: string
  readonly address?: NfeXmlAddress
}

export type NfeXmlProduct = {
  readonly lineNumber: string
  readonly code: string
  readonly description: string
  readonly ncm: string
  readonly cfop: string
  readonly commercialUnit: string
  readonly commercialQuantity: string
  readonly unitValue: string
  readonly totalValue: string
  /**
   * GTIN do produto (det/prod/cEAN) — só dígitos, 8/12/13/14 caracteres. `undefined` quando
   * ausente, vazio, "SEM GTIN" ou fora desse formato. Dígito verificador não é validado aqui.
   */
  readonly gtin?: string
  /**
   * GTIN da unidade tributável (det/prod/cEANTrib) — mesmas regras de `gtin`.
   */
  readonly taxableUnitGtin?: string
}

export type NfeXmlVolume = {
  readonly quantity?: string
  readonly species?: string
  readonly brand?: string
  readonly numbering?: string
  readonly netWeight?: string
  readonly grossWeight?: string
}

export type NfeXmlTotals = {
  readonly invoice: string
  readonly products: string
  readonly freight?: string
  readonly insurance?: string
  readonly discount?: string
  readonly otherExpenses?: string
}

export type NfeXmlProtocol = {
  readonly number: string
  readonly authorizedAt: string
  readonly statusCode: string
  readonly reason: string
}

export type NfeXmlDocument = {
  readonly accessKey: string
  readonly model: '55'
  readonly number: string
  readonly series: string
  readonly issuedAt: string
  readonly operationNature: string
  readonly operationType: string
  readonly status: 'authorized' | 'unsigned'
  readonly totals: NfeXmlTotals
  readonly issuer: NfeXmlParty
  readonly recipient?: NfeXmlParty
  readonly carrier?: NfeXmlParty
  readonly pickup?: NfeXmlParty
  readonly delivery?: NfeXmlParty
  readonly products: readonly NfeXmlProduct[]
  readonly volumes: readonly NfeXmlVolume[]
  readonly protocol?: NfeXmlProtocol
  readonly additionalInformation?: string
  readonly relatedCnpjs: readonly string[]
}

export type NfeXmlEvent = {
  readonly accessKey: string
  readonly type: string
  readonly sequence: string
  readonly occurredAt: string
  readonly description?: string
  readonly protocol?: string
  readonly statusCode?: string
  readonly reason?: string
  /** Texto da Carta de Correção (detEvento/xCorrecao) — presente só quando type é '110110' */
  readonly correctionText?: string
}

export type ImportedAuthorizedNfeXml = DfeItem & {
  readonly kind: 'authorized-nfe'
  readonly document: NfeXmlDocument & {
    readonly status: 'authorized'
    readonly protocol: NfeXmlProtocol
  }
  readonly event?: never
}

export type ImportedUnsignedNfeXml = DfeItem & {
  readonly kind: 'unsigned-nfe'
  readonly document: NfeXmlDocument & {
    readonly status: 'unsigned'
    readonly protocol?: never
  }
  readonly event?: never
}

export type ImportedNfeEventXml = DfeItem & {
  readonly kind: 'nfe-event'
  readonly document?: never
  readonly event: NfeXmlEvent
}

export type ImportedNfeXml = ImportedAuthorizedNfeXml | ImportedUnsignedNfeXml | ImportedNfeEventXml

/**
 * Filtros opcionais aplicados client-side após o retorno do SEFAZ.
 * O SEFAZ não suporta filtragem server-side — todos os filtros são aplicados sobre o resultado.
 */
export type FiltrosDfe = {
  /** Filtra por modelo de documento: '55' = NF-e, '65' = NFC-e */
  readonly modelo?: '55' | '65'
  /** Filtra por CNPJ do emitente (somente dígitos) */
  readonly cnpjEmitente?: string
  /** Filtra por situação: '1' = Autorizada, '2' = Cancelada, '3' = Denegada */
  readonly situacao?: '1' | '2' | '3'
  /** Filtra documentos com dataEmissao >= dataInicio (ISO 8601 ou YYYY-MM-DD) */
  readonly dataInicio?: string
  /** Filtra documentos com dataEmissao <= dataFim (ISO 8601 ou YYYY-MM-DD) */
  readonly dataFim?: string
  /** Filtra documentos com valorTotal >= valorMinimo */
  readonly valorMinimo?: number
  /** Filtra documentos com valorTotal <= valorMaximo */
  readonly valorMaximo?: number
  /** Filtra por schema — ex: ['resNFe', 'procNFe'] para excluir eventos */
  readonly schemas?: readonly string[]
}

export type NfeDistribuicaoResult = {
  readonly itens: readonly DfeItem[]
  /** Último NSU recebido — persista este valor no banco para retomar na próxima chamada */
  readonly ultNSU: string
  /** NSU máximo disponível na SEFAZ no momento da consulta */
  readonly maxNSU: string
  /** true se há mais páginas — continue chamando com o ultNSU atualizado */
  readonly temMais: boolean
}

export type ConsultarDFeParams = {
  readonly config: NfeDistribuicaoConfig
  /**
   * NSU a partir do qual buscar.
   * Use '000000000000000' na primeira chamada.
   * Persista e reutilize o `ultNSU` retornado para sincronização incremental.
   */
  readonly ultNSU: string
  /** Filtros opcionais aplicados client-side sobre o resultado retornado pelo SEFAZ */
  readonly filtros?: FiltrosDfe
}

export type ConsultarPorNsuParams = {
  readonly config: NfeDistribuicaoConfig
  /** NSU exato a consultar — 15 dígitos (zero-padded automaticamente) */
  readonly nsu: string
}

export type ConsultarPorChaveParams = {
  readonly config: NfeDistribuicaoConfig
  /** Chave de acesso de 44 dígitos da NF-e */
  readonly chaveNfe: string
}

export type FiscalConfig =
  | NfceConfig
  | NfeConfig
  | SatConfig
  | NfseConfig
  | NotaRpConfig
  | NfseNacionalConfig
  | CteConfig
  | MdfeConfig
  | NfeDistribuicaoConfig

export type FiscalItem = {
  /** Código interno do produto */
  readonly codigo: string
  readonly descricao: string
  /**
   * Código NCM (Nomenclatura Comum do Mercosul) — 8 dígitos.
   * Consulte: https://www.siscomex.gov.br/tabelas/ncm/
   * Ex: '84713012' (computadores portáteis), '22021000' (água com gás)
   */
  readonly ncm: string
  /**
   * CFOP — Código Fiscal de Operações e Prestações — 4 dígitos.
   * Mais usados:
   * - '5102' = Venda de mercadoria adquirida de terceiros (dentro do estado)
   * - '6102' = Venda de mercadoria adquirida de terceiros (outro estado)
   * - '5101' = Venda de produção própria (dentro do estado)
   */
  readonly cfop: string
  /**
   * CST/CSOSN — Código de Situação Tributária do ICMS.
   * Depende do CRT:
   * - CRT=1 (Simples Nacional): use CSOSN → '101','102','103','300','400','500','900'
   *   Mais comum: '500' (sem débito de ICMS — mercadoria já tributada na entrada)
   * - CRT=3 (Regime Normal): use CST → '00','10','20','40','41','50','51','60','70','90'
   *   Mais comum: '00' (tributado integralmente), '40' (isento), '41' (não tributado)
   */
  readonly cst: string
  /** Unidade de medida — ex: 'UN', 'KG', 'CX', 'LT', 'MT' */
  readonly unidade: string
  readonly quantidade: number
  readonly valorUnitario: number
  /** Deve ser exatamente quantidade * valorUnitario (com arredondamento de centavos) */
  readonly valorTotal: number
}

export type FiscalPayment = {
  readonly method: PaymentMethod
  readonly amount: number
}

export type EmitFiscalParams = {
  /** ID de rastreio da operação — aparece nos logs para debugging */
  readonly referenceId: string
  readonly items: FiscalItem[]
  readonly payments: FiscalPayment[]
  readonly totalAmount: number
  readonly discountAmount: number
  readonly customerCpf?: string
  readonly config: FiscalConfig
  /** Dados adicionais obrigatórios para NFS-e ABRASF */
  readonly nfseData?: NfseData
  /** Dados adicionais obrigatórios para NF-e (modelo 55) */
  readonly nfeData?: NfeData
  /** Dados adicionais obrigatórios para NFS-e NotaRP */
  readonly notaRpNfseData?: NotaRpNfseData
  /** Dados da DPS para NFS-e Nacional (Sefin Nacional) */
  readonly nfseNacionalData?: NfseNacionalData
  /** Dados obrigatórios para CT-e (modelo 57) */
  readonly cteData?: CteData
  /** Dados obrigatórios para MDF-e (modelo 58) */
  readonly mdfeData?: MdfeData
}

export type NfseCancelCode = '1' | '2' | '3' | '4' | '5'

export type CancelFiscalParams = {
  /** Chave de acesso de 44 dígitos retornada pelo emit() */
  readonly chaveAcesso: string
  /** Protocolo de autorização retornado pelo emit() — obrigatório para NF-e/NFC-e */
  readonly protocolo?: string
  /** Justificativa de cancelamento — mínimo 15 caracteres (exigência SEFAZ) */
  readonly justificativa: string
  readonly codigoCancelamento?: NfseCancelCode
  readonly config: FiscalConfig
}

/** Evento 110112 — encerramento do MDF-e no fim da viagem */
export type CloseMdfeParams = {
  /** Chave de acesso de 44 dígitos do MDF-e autorizado */
  readonly chaveAcesso: string
  /** Protocolo de autorização retornado pelo emit() */
  readonly protocolo: string
  /** Data do encerramento no formato AAAA-MM-DD */
  readonly dataEncerramento: string
  /** UF onde a viagem terminou — vira o cUF do evEncMDFe */
  readonly ufEncerramento: string
  /** Código IBGE de 7 dígitos do município onde a viagem terminou */
  readonly codigoMunicipioEncerramento: string
  /** Sequência do evento — 1 no encerramento normal */
  readonly sequenciaEvento?: number
  /** Encerramento feito por terceiro (contratante), não pelo emitente */
  readonly encerradoPorTerceiro?: boolean
  readonly config: MdfeConfig
}

export type TestConnectionParams = {
  readonly config: FiscalConfig
}

export type DanfceData = {
  readonly text: string
  readonly qrCodeUrl: string
  readonly urlConsulta: string
}

/** PDF do cupom fiscal (DANFCE / CF-e) em Base64 — pronto para download/impressão */
export type CupomPdfData = {
  readonly base64: string
  readonly mimeType: 'application/pdf'
  readonly fileName: string
}

export type FiscalResult = {
  readonly success: boolean
  /** Chave de acesso de 44 dígitos — guardar para cancelamento e consulta */
  readonly chaveAcesso?: string
  /** Protocolo de autorização — obrigatório para cancelamento */
  readonly protocolo?: string
  readonly numeroDocumento?: number
  readonly serie?: string
  readonly xmlAutorizado?: string
  /** XML cru do <protNFe>/<protCTe> devolvido pela SEFAZ — usado internamente para montar o nfeProc/cteProc (xmlAutorizado). */
  readonly xmlProtocolo?: string
  /** procEventoCTe — evento assinado + retorno da SEFAZ; é o arquivo do cancelamento a ser guardado. */
  readonly xmlEvento?: string
  readonly qrCodeUrl?: string
  readonly danfce?: DanfceData
  /** @deprecated Prefira `cupomPdf.base64` — mantido por compatibilidade */
  readonly danfePdfUrl?: string
  /** PDF 80mm com QR Code gerado após autorização */
  readonly cupomPdf?: CupomPdfData
  /** Código cStat da SEFAZ — ex: '100' autorizado, '225' falha schema, '209' IE inválida */
  readonly errorCode?: string
  readonly errorMessage?: string
  /** Orientação acionável em pt-BR para o cStat de rejeição, quando houver (ver SefazCstatHints). */
  readonly errorHint?: string
  readonly rawResponse: unknown
}

export type TestConnectionResult = {
  readonly ok: boolean
  readonly message: string
}
