# @adatechnology/stock-ui

Telas de estoque (opcional) com API injetada, montadas com as peças e os tokens do
[`recipes-ui`](../recipes-ui) — por isso vão **dentro** do `RecipesProvider`:

- **`IngredientStockButton`** — para o slot `renderRowActions` do `IngredientsWorkspace`: abre o painel do insumo.
- **`IngredientStockPanel`** — saldo, mínimo, registrar entrada (lote, custo, validade digitada `dd/mm/aaaa`), ajuste e
  perda com motivo; lotes com aviso de validade; últimos movimentos.
- **`StockLevelsWorkspace`** — saldos, crítico primeiro, filtro "só abaixo do mínimo", paginação no servidor.
- **`InventoryWorkspace`** — abrir (um por vez), contar em várias idas, aplicar ou cancelar com confirmação.
- **`LossReportWorkspace`** (0.2) — perdas e diferenças em dinheiro: período por atalho ou digitado, categoria,
  agrupamento, totais por categoria, tendência em barras SVG (com lista para leitor de tela), tabela ordenável,
  paginação no servidor, exportação CSV/Excel (página e todos).
- **`SuppliersWorkspace`** (0.2) — fornecedores: busca, só ativos, ordenação, paginação, exportação, criar/editar
  (`SupplierDialog`), ativar/desativar, excluir.
- **Baixa de vencido** (0.2) — `ExpiredWriteOffAction` no lote vencido da tabela de lotes e "baixar todos os vencidos"
  no `StockLevelsWorkspace`, sempre com confirmação.
- No painel do insumo (0.2): fornecedor na entrada de lote, categoria na perda e `IngredientSuppliersSection`
  (preferidos com código, embalagem, último preço e a última compra).

Cada ação nova só aparece se o `StockApi` injetado tiver o método (`getLossReport`, `writeOffExpired`,
`listSuppliers`, `createSupplier`, `updateSupplier`, `deleteSupplier`, `listIngredientSuppliers`,
`setIngredientSupplier`, `removeIngredientSupplier`): quem está na 0.1 vê as mesmas telas de antes. Textos em pt-BR
(e en), sobrescrevíveis por `messages` do `StockProvider`; moeda do `RecipesProvider`.

```tsx
import '@adatechnology/recipes-ui/styles.css'
import '@adatechnology/stock-ui/styles.css'

<RecipesProvider api={recipesApi}>
  <StockProvider api={stockApi}>
    <IngredientsWorkspace renderRowActions={(ingredient) => <IngredientStockButton ingredientId={ingredient.id} ingredientName={ingredient.name} />} />
  </StockProvider>
</RecipesProvider>
```

Empresa sem estoque: não renderize o `StockProvider` nem o botão (a API do módulo responde 404 `STOCK_DISABLED`).
