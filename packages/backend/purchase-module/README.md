# @adatechnology/purchase-module

Compras **opcional e independente**, ligado por empresa: **fornecedores** (condição de pagamento, prazo de entrega,
pedido mínimo, WhatsApp), **catálogo do fornecedor** com conversão de embalagem (saco de 25 kg → kg) e **histórico de
preço**, **pedido de compra** com número sequencial, previsão de entrega e **aprovação acima de um valor** (quem pede não
aprova), **envio ao fornecedor** (WhatsApp, e-mail ou copiar o texto), **recebimento parcial** com lote, validade,
rateio de frete/desconto, custo de chegada e divergência, **leitura do XML da NF-e**, **sugestão de compra** por
fornecedor, **atrasos** e **relatórios** (gasto por fornecedor/item/mês, entrega dos fornecedores). Tabelas no schema
Postgres `purchase`, journal próprio (`purchase_migrations`).

Funciona sozinho. Cada outro módulo entra por uma **porta opcional**; porta ausente = recurso desligado, nunca erro:

| Porta (`providers.*`) | Ligada com | O que acontece |
|---|---|---|
| `catalog` | `recipe-module` (insumos) ou cadastro do host | `itemRef` conferido (de outra empresa = 404), nome e unidade vêm de lá |
| `stock` | `stock-module` `receiveBatch` | cada linha recebida dá entrada com lote, validade e custo; idempotente por `sourceKey` |
| `payables` | `expense-module` `createExpense` (0.2+) | o recebimento vira conta a pagar com as parcelas; idempotente por `sourceRef` |
| `demand` | níveis do `stock-module` + lista de compras do `recipe-module` | sugestão de compra |
| `dispatch` | `meta-whatsapp-module`, `email-provider` | botão "enviar" por canal; sem ela, só copiar o texto |

E no sentido inverso, o estoque lê de Compras: **o que está a caminho** (`useCases.insights.incoming`) e **os
fornecedores** (`useCases.suppliers.findMany`/`list`), com Compras como a fonte quando os dois estão ligados.

## Ligando

```ts
import { createExpenseModule } from '@adatechnology/expense-module'
import { createPurchaseModule, createPurchaseRoutes, runPurchaseMigrations, type PurchaseModule } from '@adatechnology/purchase-module'
import { createModuleFetchRouter } from '@adatechnology/purchase-module/http/fetch'
import { createStockModule } from '@adatechnology/stock-module'

await runPurchaseMigrations({ db, migrate })

let purchases: PurchaseModule
const stock = createStockModule({
  db,
  providers: {
    catalog: { findIngredients: (params) => recipes.useCases.findIngredients.execute(params) },
    // A caminho na tela de saldo e no aviso de mínimo; sem isto, nada muda no estoque.
    incoming: {
      getIncoming: async ({ companyId, ingredientIds }) =>
        (await purchases.useCases.insights.incoming({ companyId, itemRefs: ingredientIds })).map((row) => ({
          ingredientId: row.itemRef, quantity: row.quantity, unit: row.unit, nextExpectedAt: row.nextExpectedAt,
        })),
    },
    // Compras é a fonte dos fornecedores: o cadastro do estoque fica só leitura (409 ao criar/editar).
    supplierDirectory: {
      findSuppliers: ({ companyId, ids }) => purchases.useCases.suppliers.findMany({ companyId, ids }),
    },
  },
})
const expenses = createExpenseModule({
  db,
  hooks: {
    // Baixa no contas a pagar → situação de pagamento da nota em Compras.
    onOccurrenceSettled: (event) => syncPayment(event),
    onOccurrenceReopened: (event) => syncPayment(event),
  },
})

purchases = createPurchaseModule({
  db,
  config: {
    isEnabledForCompany: (companyId) => settings.has(companyId, 'purchases.enabled'),
    approvalThresholdFor: (companyId) => settings.get(companyId, 'purchases.approval_threshold'), // '1500.00' ou null
    companyNameFor: (companyId) => establishments.nameOf(companyId),
    timeZone: 'America/Sao_Paulo',
  },
  providers: {
    catalog: {
      findItems: async (params) =>
        (await recipes.useCases.findIngredients.execute({ companyId: params.companyId, ingredientIds: params.itemRefs })).map(
          (ingredient) => ({ itemRef: ingredient.id, name: ingredient.name, unit: ingredient.unit }),
        ),
    },
    stock: {
      receive: async ({ companyId, actorId, itemRef, ...line }) => {
        await stock.useCases.receiveBatch.execute({
          companyId,
          actorId,
          input: { ingredientId: itemRef, quantity: line.quantity, unit: line.unit, batchCode: line.batchCode,
            costPerUnit: line.costPerUnit, expiresAt: line.expiresAt, supplierId: line.supplierId,
            reason: line.reason, sourceKey: line.sourceKey },
        })
      },
    },
    payables: {
      createPayable: async (request) => {
        const { expense } = await expenses.expenses.createExpense({
          companyId: request.companyId,
          createdBy: request.actorId ?? null,
          expense: {
            kind: 'variable',
            categoryId: await purchasesCategoryId(request.companyId),
            name: request.description,
            expectedAmount: request.total,
            installments: request.installments.map(({ dueDate, amount }) => ({ dueDate, amount })),
            supplier: request.supplier.name,
            payeeRef: request.supplier.id,
            sourceRef: request.sourceRef, // purchase-receipt:<id>: reenviar não duplica
          },
        })
        return { payableRef: expense.id }
      },
    },
  },
  hooks: {
    onApprovalRequested: (event) => notifications.send({ template: 'purchase-approval', ...event }),
    onOrdersLate: (event) => notifications.send({ template: 'purchase-late', ...event }),
    // Custo do prato com o último preço: atualiza o custo do insumo na ficha técnica.
    onReceiptPosted: (event) => updateIngredientCosts(event),
  },
})

const router = createModuleFetchRouter({ routes: createPurchaseRoutes({ module: purchases }), basePath: '/v1/purchases', authResolver })
```

`syncPayment` só olha contas que vieram de Compras (`expense.sourceRef` começa com `purchase-receipt:`) e chama
`purchases.useCases.receipts.recordPayment({ companyId, payableRef: expense.id, installmentNumber:
occurrence.installmentNumber ?? 1, paidAmount: occurrence.paidAmount, paidAt: occurrence.paidAt })`; com tudo pago a
nota fica `paid`, com parte, `partial`, e reabrir volta.

## Fluxo do pedido

`draft` → (`submit`) → `pending_approval` quando o total passa do limite → (`approve`/`reject`) → `approved` → (`send`)
→ `sent` → (`receive`, quantas vezes precisar) → `partially_received` → `received`. Com falta que não vem mais:
`close`. Antes de chegar: `cancel` (com motivo). `duplicate` copia as linhas num rascunho novo com o preço de hoje.

Atrasado = previsto para antes de hoje (no fuso da configuração) e ainda aberto. `jobs.scanLateOrders()` (uma vez por
dia, pelo cron do host) chama `onOrdersLate` uma vez por pedido por dia.

## Recebimento

```ts
await purchases.useCases.receipts.receive({
  companyId, actorId, orderId,
  input: receiveSchema.parse({
    idempotencyKey,                       // clique duplo devolve o mesmo recebimento
    invoiceKey, invoiceNumber,            // nota repetida = 409
    freight: '18.00',                     // rateado nas linhas pelo valor, centavo a centavo
    lines: [{ orderLineId, quantity: '1', unitPrice: '82.00', batchCode: 'L9', expiresAt: '2026-12-10' }],
  }),
})
```

- Parcial: o que falta continua "a caminho" até chegar ou o pedido ser encerrado.
- Custo de chegada por unidade de estoque (preço + frete − desconto rateados ÷ conversão) vai para o estoque e para o
  histórico de preço; a média ponderada da janela (`averageCostWindowDays`, padrão 90) sai em `insights.itemCosts`.
- Divergência de quantidade ou de preço (acima de `priceToleranceCents`) fica marcada na linha, com o motivo.
- Estoque ou contas fora do ar: o recebimento é gravado com `stockStatus`/`payableStatus` `failed`; `retry` reenvia as
  mesmas chaves e não duplica nada.
- NF-e: `nfe.preview({ xml, orderId })` lê o XML (sem rede, sem DTD), casa os itens com o catálogo do fornecedor e com
  as linhas pendentes, e devolve lotes, validade, frete e duplicatas prontos para o `receive`.

## Rotas

`createPurchaseRoutes({ module })` monta a tabela para o `module-http` (ou o adaptador fetch/uWS). Escopos padrão
`purchase:read`, `purchase:write`, `purchase:approve` e `purchase:service` (rotas `/service/*`, de backend para
backend). OpenAPI em `@adatechnology/purchase-module/openapi`.

## Testes

`bun test` roda as regras e as rotas sem banco; com `DRIZZLE_TEST_DATABASE_URL` roda também a integração contra
Postgres (migrations duas vezes, número sob concorrência, recebimento parcial, portas com falha e reenvio, NF-e,
sugestão, relatórios, atraso).
