---
'@adatechnology/fiscal-provider': minor
'@adatechnology/fiscal-provider-mcp': patch
---

NFS-e Nacional conforme a produção restrita da Sefin (medido em dez/2026):

- `layoutVersion` (`'1.00' | '1.01' | '1.02'`) e `resolveNfseNacionalLayout(config)`. Homologação passa a emitir `versao="1.02"` (a produção restrita recusa 1.00 e 1.01 com `E1235`); produção continua 1.00 (1.01 com `camposReformaTributaria`), como antes. No 1.02 com o grupo `IBSCBS`, `servico.codigoNbs` é obrigatório: o SDK recusa antes de enviar (`FISCAL_VALIDATION_ERROR`, `field: 'servico.codigoNbs'`, mensagem cita `E0322`). O evento de cancelamento acompanha o 1.02.
- Chave de acesso alfanumérica (`[0-9A-Z]{50}`, `NFSE_NACIONAL_ACCESS_KEY_PATTERN`) em `consult`, `cancel` e no DANFSe.
- O transporte padrão da NFS-e Nacional valida o certificado do servidor (`rejectUnauthorized: true`; a Sefin usa cadeia pública). `sefazFetch` ganhou a opção `rejectUnauthorized`; as SEFAZ estaduais seguem como antes.
- `isAmbiguousNfseNacionalFailure` reconhece `E0014` (DPS já convertida) pelo código (`NFSE_NACIONAL_DPS_ALREADY_ISSUED_CODE`).
- Guia `docs/nfse-nacional.md` atualizado (confirmado × não confirmado) e publicado no pacote npm junto do exemplo.
- MCP: prévia aceita `layoutVersion` e mostra o 1.02 de homologação; `explain_error` marca E1235, E0322 e o novo E0316 como `medido`.
