# @adatechnology/stock-contracts

Contratos do trio de estoque (opcional): `StockLevelView`, `StockBatch`, `StockMovement` (`in`, `out`, `adjust`,
`loss`), `InventoryCount`, `OrderDeductionResult`; schemas zod (`receiveBatchSchema`, `adjustStockSchema`,
`recordLossSchema`, `deductOrderSchema`, `openInventorySchema`…); erros `StockError`; portas `IngredientCatalogPort` e
`RecipeSourcePort` no formato do `recipe-module`; ganchos `onBelowMinimum`, `onBatchesExpiring`, `onMovementsRecorded`;
`planFefoConsumption` (primeiro que vence, primeiro que sai), puro.

Unidades e decimal exato vêm do [`@adatechnology/recipe-contracts`](../recipe-contracts).

## 0.2: perdas, fornecedores e baixa de vencido

- **Categoria da perda** `LOSS_CATEGORY`: `expired`, `spoiled`, `damaged`, `preparation`, `theft`, `unexplained`,
  `other` e `count_difference` (só do inventário aplicado). `recordLossSchema.category` é opcional (ausente = `other`);
  `StockMovement.category` volta `null` em movimento comum ou antigo.
- **Relatório de perdas** `lossReportQuerySchema` (período, categoria, insumo, `bucket` dia/semana/mês, `timeZone`,
  `sort`, paginação) e o tipo `LossReport` (totais e linhas em centavos, série sem buracos). Períodos puros:
  `localDateIn`, `bucketOfLocalDate`, `listBuckets`.
- **Baixa de vencido** `writeOffExpiredSchema`, `WriteOffExpiredResult`, gancho `onBatchesWrittenOff`, configuração
  `autoWriteOffExpired` (booleano ou por empresa) e `reportTimeZone`.
- **Fornecedores** `Supplier`, `createSupplierSchema`/`updateSupplierSchema` (documento só com letras e dígitos, vazio
  vira `null`), `listSuppliersQuerySchema`, `ingredientSupplierSchema` (código no fornecedor, embalagem, último preço,
  prioridade), `IngredientSupplier`, `LastPurchase`; `receiveBatchSchema.supplierId` opcional.
- `StockIngredient.costPerUnit` opcional: custo de referência do insumo para valorar perda sem lote com custo (o
  `recipe-module` já devolve o campo).

Tudo aditivo: quem está na 0.1 continua compilando (campos novos de resposta são opcionais no tipo).

