---
'@adatechnology/fiscal-provider': minor
'@adatechnology/fiscal-provider-mcp': minor
---

NFS-e Nacional: o grupo IBS/CBS deixa de ter padrão fiscal inventado (**breaking**).

Até a 0.10, com a reforma ligada (homologação, ou 1.01/1.02) e `ibscbs` ausente ou incompleto, o SDK preenchia `indFinal` 0, `cIndOp` **070101 ("transporte de carga")**, CST 000 e `cClassTrib` 000001 ("tributação integral"). Isso saía no XML e no DANFSe de qualquer serviço, inclusive hospedagem (medido em homologação).

- `buildDps`/`emit`: com a reforma ligada e sem `ibscbs: false`, `ibscbs.indicadorFinal` (`'0'|'1'`), `ibscbs.indicadorOperacao` (cIndOp, 6 dígitos), `ibscbs.cst` (3 dígitos) e `ibscbs.classificacaoTributaria` (cClassTrib, 6 dígitos) são obrigatórios. Ausente ou fora do formato = `FISCAL_VALIDATION_ERROR` antes de enviar, com `field: 'ibscbs.<campo>'` (o primeiro que falta; a mensagem lista todos). Os valores vão escapados no XML. `finNFSe` 0 e `indDest` 0 continuam fixos: são estruturais (o builder só emite NFS-e regular e o destinatário é o tomador).
- DANFSe: CST, `cClassTrib` e `cIndOp` só levam descrição quando o código está na tabela do SDK; o resto sai como `Cód. 123456`, sem descrição de outro código.
- DANFSe: `renderNfseNacionalDanfse({ xml, cancelled: true })` carimba `CANCELADA` em todas as páginas; o XML autorizado não é alterado.
- MCP: `nfse_nacional_preview_dps` recusa o grupo IBS/CBS incompleto, `nfse_nacional_checklist` lista os quatro códigos e `nfse_nacional_explain_error` explica o `FISCAL_VALIDATION_ERROR` de IBS/CBS.

**Migração:** quem emitia com a reforma ligada sem informar `ibscbs` passa a receber `FISCAL_VALIDATION_ERROR` (`field: 'ibscbs.indicadorFinal'`) em vez de uma nota com códigos de transporte de carga. Informe os quatro códigos que o contador indicar para a operação, ou `ibscbs: false` para não enviar o grupo. Produção no padrão (1.00, sem a reforma) não muda. Para manter exatamente o comportamento antigo (não recomendado fora de transporte de carga): `ibscbs: { indicadorFinal: '0', indicadorOperacao: '070101', cst: '000', classificacaoTributaria: '000001' }`.
