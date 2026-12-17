# CLAUDE.md — @adatechnology/fiscal-provider-mcp

Servidor MCP (stdio), **offline e sem segredo**, sobre o `@adatechnology/fiscal-provider`. Cinco ferramentas:
`nfse_nacional_preview_dps`, `nfse_nacional_explain_error`, `nfse_nacional_checklist`, `validate_tax_id`, `nfse_nacional_describe_flow`.
Uso e configuração: `README.md`. Guia do provider: `packages/backend/fiscal-provider/docs/nfse-nacional.md`.

## O que um agente precisa saber para não errar

- **Nenhuma ferramenta recebe certificado ou senha e nenhuma chama a rede.** Não adicione uma. Emitir, cancelar e consultar
  são do `NfseNacionalProvider`, no código do produto; este servidor só pré-visualiza, valida, explica e lista o que falta.
- **A prévia usa o mesmo `buildNfseNacionalDps` do `emit`.** O XML mostrado é o que seria assinado. `certificadoBase64` e
  `certificadoSenha` entram como string vazia só para satisfazer o tipo: o builder nunca os lê.
- **Tomador sem CPF/CNPJ é recusado** (o SDK não suporta tomador não identificado) e vira `isError`, não aviso.
- **Nenhum código `E****` é oficial.** Fonte `medido` = reproduzido na produção restrita (E1235 por `versao` 1.00/1.01,
  E0322 por falta de NBS no 1.02 com IBSCBS, E0316 por NBS inexistente); `terceiros` = guias não oficiais. Cada resposta de
  `nfse_nacional_explain_error` diz a fonte. Não promova um código para "oficial" sem ter lido o manual (que exige mTLS).
  Código desconhecido devolve `found: false`, nunca uma causa inventada.
- **Homologação é leiaute 1.02** (padrão do `fiscal-provider` >= 0.10): a prévia em homologação sem NBS e com IBS/CBS é recusada.
- **IBS/CBS não tem padrão** (`fiscal-provider` >= 0.11): com a reforma ligada, `indFinal`, `cIndOp`, CST e `cClassTrib` são
  obrigatórios e a prévia sem eles é recusada com `field: 'ibscbs.<campo>'`. Nunca sugira 070101/000001 como "padrão":
  070101 é transporte de carga. Os códigos vêm do contador; `ibscbs: false` omite o grupo. Exemplos usam códigos fictícios.
- `isAmbiguousNfseNacionalFailure` do SDK reconhece `E0014` pelo código desde o `fiscal-provider` 0.10.
- **CPF é validado aqui**, porque o SDK não exporta validador de CPF. CNPJ usa `isCnpjValid` do SDK (inclui alfanumérico).
- Em exemplos e testes use só CNPJ/CPF fictícios com dígito verificador válido; nenhuma empresa ou cliente específico.

## Armadilhas de implementação

- **Nada além do protocolo pode ir para o stdout.** Diagnóstico vai para o stderr (`main.ts`). `stdio.test.ts` sobe o binário e
  confere que o stdout só carrega JSON-RPC.
- **`FiscalValidationError` não é exportado pelo SDK.** O erro de entrada vem como `FiscalError` com `code === 'FISCAL_VALIDATION_ERROR'`
  e o campo em `rawResponse.field`.
- **O tsconfig zera `paths`** (o `tsconfig.base.json` aponta `@adatechnology/fiscal-provider` para o `src`, o que quebraria o
  `rootDir`), então `bun run check` lê os tipos de `dist/`: **construa o `fiscal-provider` antes** (`turbo` já ordena por `^build`).
  `exactOptionalPropertyTypes` está desligado de propósito: a entrada validada pelo zod carrega `| undefined`.
- **Configuração é validada no boot** (`parseEnvironment`); valor inválido falha ao iniciar nomeando a variável.
