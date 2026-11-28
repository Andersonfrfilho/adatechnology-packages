---
"@adatechnology/stock-contracts": minor
"@adatechnology/stock-module": minor
"@adatechnology/stock-ui": minor
"@adatechnology/recipes-ui": minor
---

Estoque: perdas por categoria e relatório em dinheiro (período, categoria, insumo, série por dia/semana/mês), baixa de
lote vencido como perda (manual, idempotente, ou automática no job com `autoWriteOffExpired`), fornecedores,
fornecedor na entrada de lote, preferidos por insumo e último preço pago. Migration `0001` só acrescenta; quem está na
0.1 continua funcionando. `recipes-ui` passa a exportar `ListToolbar`, `ExportMenu`, `buildSpreadsheetBlob` e
`downloadBlob` para as telas irmãs.
