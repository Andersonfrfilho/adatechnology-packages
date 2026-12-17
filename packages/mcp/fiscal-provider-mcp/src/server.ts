/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Servidor MCP offline sobre o `@adatechnology/fiscal-provider`.
 *
 * Nenhuma ferramenta recebe certificado ou senha, e nenhuma chama a rede do governo: emitir é com o provider, no
 * código do produto. Aqui o agente ganha o que não precisa de segredo — pré-visualizar a DPS, validar documento,
 * explicar erro e listar o que falta antes de emitir.
 */

import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { buildChecklist } from './checklist.util'
import { NFSE_NACIONAL_ERRORS, SOURCE_LABEL, extractErrorCode, findError } from './nfse-nacional-errors.constant'
import { NFSE_NACIONAL_FLOW } from './nfse-nacional-flow.constant'
import { SERVER_NAME, SERVER_VERSION, type ServerEnvironment } from './fiscal-provider-mcp.constant'
import { PreviewDpsError, previewDps } from './preview-dps.util'
import { validateTaxId } from './tax-id.util'

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean }

function ok(value: unknown): ToolResult {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  return { content: [{ text, type: 'text' }] }
}

function fail(message: string): ToolResult {
  return { content: [{ text: `Erro: ${message}`, type: 'text' }], isError: true }
}

const digits = (length: number, label: string) =>
  z.string().regex(new RegExp(`^\\d{${length}}$`), `${label} deve ter ${length} dígitos`)

export function createFiscalProviderMcpServer(environment: ServerEnvironment): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION })
  const defaultEnvironment = environment.NFSE_NACIONAL_DEFAULT_ENVIRONMENT

  server.registerTool(
    'nfse_nacional_preview_dps',
    {
      description:
        'Monta, sem assinar e sem rede, a DPS da NFS-e Nacional que o @adatechnology/fiscal-provider enviaria, e devolve o Id (45 caracteres), ' +
        'o XML, a versão do leiaute (1.00, 1.01 ou 1.02), o tpAmb e avisos (ex.: "produção emite 1.00 sem IBSCBS"). ' +
        'Use para conferir o que vai no XML antes de emitir ou para entender um erro de esquema. NÃO recebe certificado nem senha ' +
        'e NÃO emite nota. Recusa tomador sem CPF/CNPJ (o SDK não suporta tomador não identificado) e, com a reforma ligada, ' +
        'grupo IBS/CBS sem indFinal, cIndOp, CST ou cClassTrib (sem padrão desde o fiscal-provider 0.11).',
      inputSchema: z.object({
        environment: z
          .enum(['homologacao', 'producao'])
          .optional()
          .describe('Padrão: o configurado no servidor (homologação). Produção muda a versão do leiaute.'),
        cnpjPrestador: z
          .string()
          .describe('CNPJ do prestador (14 caracteres, com ou sem máscara). Use um fictício válido em exemplos.'),
        codigoMunicipioEmissor: digits(7, 'codigoMunicipioEmissor').describe(
          'Código IBGE do município emissor (7 dígitos)',
        ),
        opcaoSimplesNacional: z.enum(['1', '2', '3']).describe("'1' não optante, '2' MEI, '3' optante ME/EPP"),
        regimeApuracaoSimples: z.enum(['1', '2', '3']).optional().describe('regApTribSN, só para ME/EPP'),
        regimeEspecialTributacao: z.string().optional().describe("regEspTrib; padrão '0'"),
        camposReformaTributaria: z
          .boolean()
          .optional()
          .describe(
            'Liga finNFSe/indDest/IBSCBS. Padrão do SDK: ligado em homologação (versao 1.02), desligado em produção (1.00)',
          ),
        layoutVersion: z
          .enum(['1.00', '1.01', '1.02'])
          .optional()
          .describe(
            'Versão do leiaute. Padrão: 1.02 em homologação (a produção restrita recusa 1.00/1.01 com E1235), 1.00 em produção',
          ),
        serieDps: z.string().optional().describe("Série da DPS (1 a 5 dígitos). Padrão '1'"),
        versaoAplicativo: z.string().optional().describe('verAplic (1 a 20 caracteres)'),
        numeroDps: z
          .string()
          .regex(/^\d{1,15}$/, 'numeroDps deve ter 1 a 15 dígitos')
          .describe('Número da DPS (nDPS), controlado por quem emite'),
        dataCompetencia: z.string().optional().describe('AAAA-MM-DD. Padrão: data de emissão (Brasília)'),
        dataEmissao: z
          .string()
          .optional()
          .describe('Instante ISO 8601 da emissão. Padrão: agora. Fixe para uma prévia reproduzível'),
        tomador: z.object({
          documento: z.string().describe('CPF (11) ou CNPJ (14 dígitos) do tomador. Obrigatório'),
          nome: z.string(),
          email: z.string().optional(),
          telefone: z.string().optional(),
          endereco: z
            .object({
              codigoMunicipio: digits(7, 'codigoMunicipio'),
              cep: z.string(),
              logradouro: z.string(),
              numero: z.string(),
              bairro: z.string(),
              complemento: z.string().optional(),
            })
            .optional(),
        }),
        servico: z.object({
          codigoTributacaoNacional: z.string().describe('cTribNac, 6 dígitos (não é CNAE)'),
          codigoTributacaoMunicipal: z.string().optional(),
          codigoNbs: z
            .string()
            .optional()
            .describe('NBS, 9 dígitos sem pontos. Vai no XML com a reforma; obrigatório no 1.02 com IBSCBS (E0322)'),
          descricao: z.string(),
          codigoMunicipioPrestacao: z.string().describe('IBGE de 7 dígitos onde o serviço foi prestado'),
          valor: z.union([z.string(), z.number()]).describe('Em reais, até 2 casas'),
        }),
        issqn: z
          .object({
            tipo: z.enum(['1', '2', '3', '4']).optional(),
            retido: z.boolean().optional(),
            aliquota: z.union([z.string(), z.number()]).optional(),
          })
          .optional(),
        percentualTributosSimples: z.union([z.string(), z.number()]).optional().describe('pTotTribSN; padrão 4.50'),
        ibscbs: z
          .union([
            z.literal(false),
            z.object({
              indicadorFinal: z.enum(['0', '1']).optional(),
              indicadorOperacao: z.string().optional().describe('cIndOp, 6 dígitos'),
              cst: z.string().optional().describe('CST do IBS/CBS, 3 dígitos'),
              classificacaoTributaria: z.string().optional().describe('cClassTrib, 6 dígitos'),
            }),
          ])
          .optional()
          .describe(
            'Grupo IBSCBS. SEM PADRÃO (fiscal-provider >= 0.11): com a reforma ligada os quatro campos são obrigatórios, senão a prévia é ' +
              'recusada com o campo que falta. Códigos do contador. false omite o grupo',
          ),
      }),
    },
    async (input) => {
      try {
        const {
          tomador,
          servico,
          issqn,
          percentualTributosSimples,
          ibscbs,
          numeroDps,
          dataCompetencia,
          dataEmissao,
          ...config
        } = input

        const emissao = dataEmissao === undefined ? undefined : new Date(dataEmissao)
        if (emissao !== undefined && Number.isNaN(emissao.getTime()))
          return fail('dataEmissao não é uma data ISO 8601 válida')

        const result = previewDps(
          {
            config: {
              environment: config.environment ?? defaultEnvironment,
              cnpj: config.cnpjPrestador,
              codigoMunicipioEmissor: config.codigoMunicipioEmissor,
              opcaoSimplesNacional: config.opcaoSimplesNacional,
              ...(config.regimeApuracaoSimples === undefined
                ? {}
                : { regimeApuracaoSimples: config.regimeApuracaoSimples }),
              ...(config.regimeEspecialTributacao === undefined
                ? {}
                : { regimeEspecialTributacao: config.regimeEspecialTributacao }),
              ...(config.camposReformaTributaria === undefined
                ? {}
                : { camposReformaTributaria: config.camposReformaTributaria }),
              ...(config.layoutVersion === undefined ? {} : { layoutVersion: config.layoutVersion }),
              ...(config.serieDps === undefined ? {} : { serieDps: config.serieDps }),
              ...(config.versaoAplicativo === undefined ? {} : { versaoAplicativo: config.versaoAplicativo }),
            },
            data: {
              numeroDps,
              ...(dataCompetencia === undefined ? {} : { dataCompetencia }),
              ...(emissao === undefined ? {} : { dataEmissao: emissao }),
              tomador,
              servico,
              ...(issqn === undefined ? {} : { issqn }),
              ...(percentualTributosSimples === undefined ? {} : { percentualTributosSimples }),
              ...(ibscbs === undefined ? {} : { ibscbs }),
            },
          },
          emissao,
        )
        return ok(result)
      } catch (error) {
        if (error instanceof PreviewDpsError) return fail(error.message)
        throw error
      }
    },
  )

  server.registerTool(
    'nfse_nacional_explain_error',
    {
      description:
        'Explica um código de erro da NFS-e Nacional (E0014, E1235, E0322, E0316, HTTP_503, CERT_LOAD_ERROR...) ou um texto de errorMessage: causa provável, ação e ' +
        'se a nota pode ter sido emitida mesmo assim (falha ambígua). Cada resposta diz a fonte: "medido" (reproduzido na produção restrita) ' +
        'ou "terceiros" (guias não oficiais); nenhum E**** vem do manual oficial. Use quando emit/cancel devolver success=false.',
      inputSchema: z.object({
        error: z.string().min(1).describe('Código (ex.: E0014) ou o errorMessage inteiro, como "[E0014] ..."'),
      }),
    },
    async ({ error }) => {
      const entry = findError(error)
      if (entry === undefined) {
        return ok({
          found: false,
          code: extractErrorCode(error) ?? null,
          message:
            'Código desconhecido neste catálogo. Não presuma a causa: leia o errorMessage completo e a rawResponse do FiscalResult. ' +
            'O manual e o Swagger oficiais só abrem com certificado (mTLS).',
          knownCodes: NFSE_NACIONAL_ERRORS.map((item) => item.code),
        })
      }
      return ok({
        found: true,
        code: entry.code,
        fonte: SOURCE_LABEL[entry.source],
        oficial: entry.source === 'sdk',
        causa: entry.meaning,
        acao: entry.action,
        podeTerEmitido: entry.mayHaveIssued,
      })
    },
  )

  server.registerTool(
    'nfse_nacional_checklist',
    {
      description:
        'Lista o que falta para emitir NFS-e Nacional num caso concreto. Passe os campos que o usuário JÁ tem (todos opcionais); devolve "faltam", ' +
        '"atencao" e "ok". Cobre A1 do CNPJ do prestador, município aderente, cTribNac, NBS, IBS/CBS (sem padrão), regime, série/numeração e tomador com CPF/CNPJ. ' +
        'Use no início, antes de escrever a integração ou quando a emissão falhar por dado ausente.',
      inputSchema: z.object({
        environment: z.enum(['homologacao', 'producao']).optional(),
        cnpjPrestador: z.string().optional(),
        certificadoA1Disponivel: z
          .boolean()
          .optional()
          .describe('Há um .pfx A1 do prestador (sim/não). Não envie o arquivo nem a senha'),
        certificadoCnpjConfere: z.boolean().optional().describe('O CNPJ do certificado é o do prestador'),
        codigoMunicipioEmissor: z.string().optional(),
        municipioAderenteAoEmissorNacional: z.boolean().optional(),
        codigoTributacaoNacional: z.string().optional(),
        codigoNbs: z.string().optional(),
        opcaoSimplesNacional: z.enum(['1', '2', '3']).optional(),
        regimeApuracaoSimples: z.enum(['1', '2', '3']).optional(),
        camposReformaTributaria: z.boolean().optional(),
        ibscbs: z
          .union([
            z.literal(false),
            z.object({
              indicadorFinal: z.string().optional(),
              indicadorOperacao: z.string().optional(),
              cst: z.string().optional(),
              classificacaoTributaria: z.string().optional(),
            }),
          ])
          .optional()
          .describe(
            'Códigos IBS/CBS que o usuário já tem (indFinal, cIndOp, CST, cClassTrib); false = não enviar o grupo',
          ),
        serieDps: z.string().optional(),
        numeracaoDpsControlada: z.boolean().optional().describe('Quem chama persiste ou deriva o número da DPS'),
        tomadorDocumento: z.string().optional(),
        tomadorNome: z.string().optional(),
        valorServico: z.union([z.string(), z.number()]).optional(),
        descricaoServico: z.string().optional(),
        caso: z.enum(['hospedagem', 'generico']).optional(),
      }),
    },
    async (input) => ok(buildChecklist(input)),
  )

  server.registerTool(
    'validate_tax_id',
    {
      description:
        'Valida CPF (11 dígitos) ou CNPJ (14, inclusive o alfanumérico) pelo dígito verificador, com ou sem máscara. Diz também se o documento ' +
        'serve como tomador.documento da NFS-e Nacional (o SDK só aceita dígitos). Offline.',
      inputSchema: z.object({ taxId: z.string().describe('CPF ou CNPJ, com ou sem pontuação') }),
    },
    async ({ taxId }) => ok(validateTaxId(taxId)),
  )

  server.registerTool(
    'nfse_nacional_describe_flow',
    {
      description:
        'Descreve em texto curto o fluxo emitir, DANFSe, consultar e cancelar da NFS-e Nacional no SDK, a regra de idempotência e as limitações ' +
        '(tomador obrigatório, versão do leiaute). Use quando precisar de visão geral antes de escolher outra ferramenta.',
      inputSchema: z.object({}),
    },
    async () => ok(NFSE_NACIONAL_FLOW),
  )

  return server
}
