# @adatechnology/purchase-contracts

Contratos do módulo de Compras: tipos (`Supplier`, `SupplierItem`, `PurchaseOrder`, `Receipt`, `PurchaseSuggestion`,
`NfePreview`…), schemas zod das rotas, erros com código estável (`PURCHASE_*`), as portas opcionais
(`ItemCatalogPort`, `StockReceiptPort`, `PayablesPort`, `DemandSourcePort`, `OrderDispatchPort`) e os hooks.

Regras puras, sem banco, usadas pelo módulo e pela tela:

- `allowedActions(status)`, `canPerform`, `requiresApproval`, `isOrderLate`: o que o pedido permite agora;
- `computeTotals`, `allocateExtras` (frete e desconto rateados centavo a centavo), `landedUnitCost`,
  `weightedAverageCost`, `divergenceOf`, `statusAfterReceipt`;
- `buildSuggestion` (falta − a caminho, arredondado para a embalagem, agrupado pelo fornecedor preferido);
- `buildInstallments`, `parsePaymentTerms('30/60/90')`, `formatPaymentTerms`;
- `buildOrderMessage` (texto do pedido para WhatsApp/e-mail);
- `parseNfeXml` (NF-e 4.00: itens, rastro de lote/validade, totais e duplicatas; recusa DTD).

Dinheiro e quantidade trafegam como texto decimal (`"12.5000"`) com a aritmética exata do `recipe-contracts`.
