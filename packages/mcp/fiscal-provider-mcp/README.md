# @adatechnology/fiscal-provider-mcp

Servidor MCP **offline e sem segredo** para quem integra a **NFS-e Nacional** com o
[`@adatechnology/fiscal-provider`](../../backend/fiscal-provider). Ele não emite nota: ajuda o agente a montar, conferir e
entender a DPS antes de você emitir pelo provider.

**Nenhuma ferramenta recebe certificado ou senha e nenhuma chama a rede do governo.**

## Registrar no Claude Code

```bash
claude mcp add ada-fiscal -- npx -y @adatechnology/fiscal-provider-mcp
```

| Variável | Obrigatória | Padrão | Para quê |
|---|---|---|---|
| `NFSE_NACIONAL_DEFAULT_ENVIRONMENT` | | `homologacao` | ambiente usado quando a ferramenta não recebe `environment` (`homologacao` ou `producao`) |

## Ferramentas

| Ferramenta | Quando usar |
|---|---|
| `nfse_nacional_preview_dps` | Conferir o que vai no XML: Id de 45 caracteres, XML, `versao` (1.00/1.01/1.02; aceita `layoutVersion`), `tpAmb` e avisos (ex.: "produção emite 1.00 sem IBSCBS"). Recusa tomador sem CPF/CNPJ, no 1.02 com IBS/CBS DPS sem NBS (E0322) e, com a reforma ligada, grupo IBS/CBS sem `indFinal`, `cIndOp`, CST ou `cClassTrib` (sem padrão desde o `fiscal-provider` 0.11) |
| `nfse_nacional_explain_error` | `emit`/`cancel` devolveu `success: false`: causa, ação e se a nota pode ter nascido. Cada código diz a fonte: `medido` (E1235, E0322, E0316, reproduzidos na produção restrita em dez/2026) ou `terceiros` (guias não oficiais). Nenhum vem do manual oficial |
| `nfse_nacional_checklist` | Início de uma integração ou emissão falhando por dado ausente: lista o que falta (inclui os quatro códigos IBS/CBS com a reforma ligada), o que merece atenção e o que está ok |
| `validate_tax_id` | CPF/CNPJ (inclusive alfanumérico) pelo dígito verificador; diz se serve de `tomador.documento` |
| `nfse_nacional_describe_flow` | Visão geral do fluxo emitir → DANFSe → consultar → cancelar, idempotência e limitações |

## Limites

- Só descreve o que foi verificado no código do `fiscal-provider` ou medido na produção restrita. O manual e o Swagger oficiais do Sistema Nacional só abrem
  com certificado (mTLS) e não foram lidos: veja "Não confirmado" em
  [`docs/nfse-nacional.md`](../../backend/fiscal-provider/docs/nfse-nacional.md).
- CNPJ/CPF dos exemplos e dos testes são fictícios.

## Desenvolvimento

```bash
pnpm --filter @adatechnology/fiscal-provider build   # o check lê os tipos de dist/
pnpm --filter @adatechnology/fiscal-provider-mcp check
pnpm --filter @adatechnology/fiscal-provider-mcp test
pnpm --filter @adatechnology/fiscal-provider-mcp build
```
