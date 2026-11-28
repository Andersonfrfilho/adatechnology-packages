# @adatechnology/stock-module

Estoque **opcional**, ligado por empresa: saldo por insumo com **mínimo** e aviso, **lotes com validade** e varredura
diária, **movimentos** (entrada, saída, ajuste, perda) com motivo e autor, **baixa por pedido através da ficha técnica**
(idempotente por linha) e **inventário**. Tabelas no schema Postgres `stock`, journal próprio (`stock_migrations`).

Não tem cadastro de insumo nem ficha: os dois vêm do [`recipe-module`](../recipe-module) (ou do host) por portas no
mesmo formato. Em troca, `useCases.getLevels` é o `StockLevelPort` que o `recipe-module` usa para descontar o estoque
da lista de compras.

## Ligando com o recipe-module

```ts
import { createRecipeModule } from '@adatechnology/recipe-module'
import { createStockModule, createStockRoutes, runStockMigrations, type StockModule } from '@adatechnology/stock-module'
import { createModuleFetchRouter } from '@adatechnology/stock-module/http/fetch'

await runStockMigrations({ db, migrate })

// Os dois se referem: a ficha lê o saldo pela porta (só na hora da chamada), o estoque lê insumos e fichas.
let stock: StockModule
const recipes = createRecipeModule({
  db,
  providers: { stockLevels: { getLevels: (params) => stock.useCases.getLevels.getLevels(params) } },
})

stock = createStockModule({
  db,
  config: {
    // Ligado só para quem contratou; desligado = rotas 404, baixa `disabled` e a lista de compras sem desconto.
    isEnabledForCompany: (companyId) => companySettings.hasStock(companyId),
    expiryAlertDays: 7,
  },
  providers: {
    catalog: { findIngredients: (params) => recipes.useCases.findIngredients.execute(params) },
    recipes: { lookup: (params) => recipes.useCases.lookupRecipes.execute(params) },
  },
  hooks: {
    onBelowMinimum: (event) => notifications.send({ template: 'stock-below-minimum', ...event }),
    onBatchesExpiring: ({ companyId, batches }) => notifications.send({ template: 'stock-expiring', companyId, batches }),
  },
})

const stockRouter = createModuleFetchRouter({ routes: createStockRoutes({ module: stock }), basePath: '/v1/stock', authResolver })
```

A porta de catálogo só pede `{ id, name, unit }`; outro cadastro de insumo do host serve igual.

## Baixa por pedido

Chame do backend do host quando o pedido entra em preparo (ou na rota `POST /service/orders/deductions`):

```ts
await stock.useCases.deductOrder.execute({
  companyId,
  actorId: user.id,
  input: { orderId: order.id, lines: order.items.map((item) => ({ lineKey: item.id, productId: item.productId, quantity: String(item.quantity) })) },
})
```

- A chave `order:<orderId>:<lineKey>` entra na tabela `stock.deductions` (PK) na mesma transação dos movimentos: retry,
  reenvio e duas chamadas simultâneas baixam **uma vez**.
- Necessidade pela ficha (`calculateIngredientNeedsExact` do contracts), convertida para a unidade do insumo; sai dos
  lotes que vencem antes (FEFO). O que não couber em lote sai sem lote e o saldo fica negativo, visível no painel —
  o pedido nunca trava por falta de entrada registrada.
- Produto sem ficha volta em `productsWithoutRecipe`. Produto composto (combo): o host expande nos componentes antes.

## Concorrência e integridade

Toda mudança de saldo passa por um único caminho, dentro de transação, com os níveis travados em ordem de id (sem
deadlock entre pedidos) e os lotes travados (`FOR UPDATE`). Banco recusa: saldo de lote negativo ou acima da
quantidade, movimento zero, mínimo negativo, dois inventários abertos (índice parcial). Cada nível guarda a unidade em
que nasceu; a leitura converte se a unidade do insumo mudou entre compatíveis (g ↔ kg).

## Rotas

| Método e caminho | Escopo | O que faz |
|---|---|---|
| `GET /levels?belowMinimum=` · `GET /levels/:ingredientId` | leitura | saldos (abaixo do mínimo primeiro) |
| `PUT /levels/:ingredientId/minimum` | escrita | define ou tira o mínimo |
| `POST /batches` · `GET /batches` | escrita / leitura | entrada de lote (validade e custo opcionais); lotes com saldo, vencendo na janela |
| `POST /adjustments` · `POST /losses` | escrita | ajuste com direção e motivo; perda de um lote ou FEFO |
| `GET /movements` | leitura | histórico por insumo, tipo e período |
| `GET/POST /inventories` · `GET /inventories/:id` · `PUT /inventories/:id/counts` · `POST /inventories/:id/apply` · `POST /inventories/:id/cancel` | leitura / escrita | inventário |
| `GET /reports/losses` | leitura | perdas e diferenças de inventário em dinheiro (0.2) |
| `POST /batches/expired/write-offs` | escrita | baixa lote vencido como perda, um ou todos (0.2) |
| `GET/POST /suppliers` · `GET/PATCH/DELETE /suppliers/:id` | leitura / escrita | fornecedores (0.2) |
| `GET /ingredients/:ingredientId/suppliers` · `PUT/DELETE /ingredients/:ingredientId/suppliers/:supplierId` | leitura / escrita | preferidos do insumo (0.2) |
| `GET /purchases/last-prices` | leitura | último custo pago por insumo e fornecedor (0.2) |
| `POST /service/orders/deductions` · `POST /service/levels/lookup` | serviço | baixa por pedido; saldo em lote |

Escopos padrão `stock:read`, `stock:write`, `stock:service` (configuráveis); empresa sempre do token.

## Job de validade

```ts
// cron diário do host (worker): agrupa por empresa e chama hooks.onBatchesExpiring
await stock.useCases.scanExpiringBatches.execute({ withinDays: 7 })
```

Com `config.autoWriteOffExpired` (`true` ou `(companyId) => boolean`), a mesma rodada **baixa como perda** (`expired`)
o saldo dos lotes já vencidos antes de avisar os que vão vencer, chama `hooks.onBatchesWrittenOff` com
`automatic: true` e devolve `writtenOff` no resultado. Sem a opção, nada muda em relação à 0.1.

## Perdas, diferenças e baixa de vencido (0.2)

- **Categoria**: toda perda tem categoria (`expired`, `spoiled`, `damaged`, `preparation`, `theft`, `unexplained`,
  `other`); a aplicação do inventário grava `count_difference` nos ajustes. Linha antiga fica `null` e conta como
  `other`. Ajuste manual (`/adjustments`) não é perda e não entra no relatório.
- **Relatório** (`getLossReport`, `GET /reports/losses`): período (padrão 30 dias, máximo 400), categoria, insumo,
  série por dia, semana (começa na segunda) ou mês no fuso pedido (`timeZone`, padrão `config.reportTimeZone` ou UTC),
  ordenação por valor, quantidade, insumo, categoria ou movimentos, paginação. Quantidade é líquida: na diferença de
  inventário, sobra entra negativa.
- **Regra de valor**: `|quantidade| × custo do lote` quando o movimento tem lote com custo; senão
  `× costPerUnit do insumo` vindo da porta `catalog` (o `recipe-module` já devolve); senão zero, contado em
  `unvaluedMovementCount`. Conta exata em racional, arredondada para centavos por linha; o total é a soma das linhas.
- **Baixa de vencido** (`writeOffExpiredBatches`, `POST /batches/expired/write-offs`): `{ batchId }` baixa um lote
  (422 `STOCK_BATCH_NOT_EXPIRED` se ainda vale) ou `{}` baixa todos os vencidos com saldo (até 200 por chamada,
  `hasMore`). Idempotente pela chave `batch-write-off:<lote>` em `stock.deductions`, na mesma transação: clique duplo,
  retry e o job juntos baixam uma vez. O lote ganha `writtenOffAt`.

## Fornecedores (0.2)

`stock.suppliers` por empresa (nome, documento único na empresa quando informado, contato, e-mail, telefone,
observações, ativo). Fornecedor com lote recebido não se exclui (409 `STOCK_SUPPLIER_IN_USE`): desative. A entrada de
lote aceita `supplierId` (de outra empresa = 404). `stock.ingredient_suppliers` liga insumo a fornecedor com código no
fornecedor, embalagem, último preço informado e prioridade. `listLastPurchases` devolve o lote mais recente com custo
por insumo e fornecedor (custo convertido para a unidade atual do insumo) — o que uma sugestão de compra precisa; o
módulo não decide compra.

## Com Compras (0.3)

Três plugues opcionais para o [`purchase-module`](../purchase-module); sem eles, nada muda:

- `input.sourceKey` no `receiveBatch` (ex.: `purchase-receipt:<recebimento>:<linha>`): a mesma chave não dá entrada
  duas vezes, nem em paralelo (mesma tabela da baixa por pedido);
- `providers.incoming` (`IncomingSupplyPort`): o saldo ganha `incomingQuantity`, `projectedQuantity` e
  `nextExpectedAt`, e `onBelowMinimum` recebe `incomingQuantity` para o host decidir se ainda avisa;
- `providers.supplierDirectory` (`SupplierDirectoryPort`): os fornecedores passam a vir de Compras. Criar, editar e
  excluir aqui respondem `409 STOCK_SUPPLIERS_MANAGED_EXTERNALLY`; o fornecedor usado numa entrada é espelhado com o
  mesmo id (de outra empresa = 404).

## Persistência própria do host

`StockPersistence.suppliers` e `.analytics` são opcionais (persistência própria feita sobre a 0.1 continua
compilando); sem elas, só as rotas novas respondem erro de configuração. `createDrizzleStockPersistence` e
`createInMemoryStockPersistence` trazem tudo. A migration `0001_losses_suppliers` só acrescenta (tabelas novas e
colunas anuláveis).

## Testes

`bun test` (dublê em memória com transações em fila e desfeitas por cópia) e, com
`DRIZZLE_TEST_DATABASE_URL`, a integração em Postgres: baixas simultâneas da mesma linha (uma aplica), oito pedidos
simultâneos somando certo, FEFO, índice parcial do inventário, a varredura, o agrupamento do relatório no fuso, a
baixa de vencido concorrente (uma vez), o documento único de fornecedor e o último preço por `DISTINCT ON`.
