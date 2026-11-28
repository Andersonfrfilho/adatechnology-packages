# Adoção: módulo de Compras do SDK no Comandada

Roteiro para ligar **Compras** (`purchase-*`) no Comandada: fornecedores, pedido de compra com aprovação, envio ao
fornecedor, chegada parcial com lote e validade, leitura do XML da NF-e, sugestão de compra e relatórios. Escrito a
partir da leitura do código do Comandada em `main` (`4ca21eb`, só leitura; nada foi alterado lá). Os exemplos usam ids
fictícios.

Compras funciona sozinho. Cada outro módulo entra por uma porta opcional, e o Comandada liga só o que já usa:

| Com isto ligado no Comandada | Compras passa a | Porta |
|---|---|---|
| nada além de Compras | ter fornecedores, pedidos, chegadas, NF-e, relatórios | — |
| estoque do SDK (`stock-module`) | dar entrada no estoque na chegada; o saldo mostra "a caminho" | `stock`, e no estoque `incoming` + `supplierDirectory` |
| contas a pagar (`expense-module`, já em uso em `/accounts-payable`) | lançar a conta com as parcelas; a baixa marca a nota como paga | `payables` + hooks do expense |
| ficha técnica do SDK (`recipe-module`) | validar o insumo e atualizar o custo do prato com o último preço | `catalog` + `onReceiptPosted` |
| WhatsApp do restaurante | enviar o pedido ao fornecedor | `dispatch` |

> Os pacotes saem no npm só depois do merge do PR #61 do SDK (`publish.yml` roda em `main`). Antes de começar:
> `npm view @adatechnology/purchase-module dist-tags` e use a versão exata.

## 1. Pacotes e versões

| Lado | Pacote | Versão | Hoje no Comandada |
|---|---|---|---|
| API | `@adatechnology/purchase-contracts` | `0.1.0` | — |
| API | `@adatechnology/purchase-module` | `0.1.0` | — |
| API | `@adatechnology/expense-module` | `0.2.0` | `0.1.0` (sobe; migration `0001` aditiva: coluna `source_ref` e índice) |
| API | `@adatechnology/stock-contracts`, `stock-module` | `0.3.0` | — (só se a adoção do estoque já foi feita, ver §2) |
| API | `@adatechnology/recipe-contracts`, `recipe-module` | `0.1.0` | — (idem) |
| Web | `@adatechnology/purchase-ui` | `0.1.0` | — |
| Web | `@adatechnology/recipes-ui` | `0.2.0` | — (o `purchase-ui` usa as peças, o idioma e os tokens dele) |
| Web | `@adatechnology/stock-ui` | `0.3.0` | — (só com o estoque do SDK) |

Versão fixa, sem `^`, como o resto das dependências do Comandada.

## 2. Ordem

O Comandada ainda tem o estoque e a ficha feitos à mão (`public.ingredients`, `stock_batches`, `stock_movements`,
`DeductStockForOrderUseCase`); a troca pelo SDK está em
[`comandada-recipe-stock-coupons.md`](./comandada-recipe-stock-coupons.md) e **não foi aplicada**. Duas formas:

1. **Recomendada:** aplicar primeiro aquele roteiro (ficha + estoque) e depois este. A chegada da compra entra no
   `stock.batches` pelo `receiveBatch` com `sourceKey`, o saldo ganha "a caminho" e o custo do insumo vem da compra.
2. **Compras antes do estoque:** ligar só `catalog` (lendo `public.ingredients`), `payables` e `dispatch`. A chegada
   **não** mexe no estoque antigo (sem porta `stock`), e o painel avisa para dar entrada no estoque à mão. Não escrever
   um adaptador da porta `stock` para `stock_batches`: o estoque antigo vai embora, e o adaptador viraria dívida.

Em qualquer das duas, `itemRef` = **id do insumo** (`public.ingredients.id`, que a adoção da ficha preserva em
`recipes.ingredients.id`). Assim nada é remapeado quando o estoque do SDK chegar.

## 3. O que existe hoje e para onde vai

| Hoje no Comandada | Vai para | Observação |
|---|---|---|
| Fornecedor só como texto: `public.expenses.supplier` (gastos avulsos) e `ingredients` sem fornecedor | `purchase.suppliers` | Não há tabela de fornecedor. Ver §4 para a carga inicial. |
| Compra de insumo lançada como gasto avulso (`/expenses`, categoria `ingredientes`) | chegada de pedido (`/purchases/orders/:id/receipts`) → conta a pagar | O gasto avulso continua existindo para o que não é pedido (gás, manutenção). |
| `ingredients.cost_per_unit` digitado à mão | atualizado pela chegada (`onReceiptPosted`, §5.4) | Último custo de chegada, ou a média da janela, decisão do dono (§9). |
| Contas a pagar do SDK em `/accounts-payable` (`AccountsPayableRoutes.ts`, `infra/expenses/expenseModule.ts`) | o mesmo módulo, agora recebendo as contas de Compras | Nada muda nas contas existentes. |
| Aviso de vencimento (`AccountDueAlerter`, fila `FINANCE_DUE_ALERTS_QUEUE`) | continua; ganha a rodada de atrasos de Compras (§5.5) | |
| WhatsApp do restaurante por `BotMessageProvider.sendText` | porta `dispatch` do pedido ao fornecedor | Ver §5.3: a conversa com o fornecedor aparece no atendimento. |

## 4. Dados

Schema novo (`purchase`), sem cópia obrigatória. `runPurchaseMigrations` no boot, em
`infra/database/connection.ts`, ao lado de `runExpenseMigrations` (que sobe para a `0001` sozinha ao trocar a versão).

**Carga inicial de fornecedores (opcional).** Os nomes já digitados nos gastos avulsos servem de ponto de partida,
mas são texto livre ("Atacadão", "atacadao", "Atacadão centro"). Gerar a lista para o dono revisar, não importar
direto:

```sql
SELECT establishment_id, trim(supplier) AS name, count(*) AS uses, max(expense_date) AS last_used
FROM public.expenses
WHERE coalesce(trim(supplier), '') <> ''
GROUP BY establishment_id, trim(supplier)
ORDER BY establishment_id, uses DESC;
```

Depois da revisão, criar pelo use case (`suppliers.create`, que normaliza documento e telefone) num script de uma vez,
nunca por `INSERT` no schema `purchase`.

## 5. Ligação na API

Arquivo novo `apps/api/src/infra/purchases/purchaseModule.ts`, no molde de `infra/expenses/expenseModule.ts`
(uma instância por processo, `companyId` = `establishmentId`).

### 5.1 Módulo

```ts
export const purchaseModule = createPurchaseModule({
  db,
  config: {
    isEnabledForCompany: (establishmentId) => purchaseSettings(establishmentId).then((s) => s.enabled === true),
    approvalThresholdFor: (establishmentId) => purchaseSettings(establishmentId).then((s) => s.approval_threshold ?? null),
    companyNameFor: (establishmentId) => establishmentName(establishmentId),
    timeZone: 'America/Sao_Paulo',
  },
  providers: { catalog, stock /* só com o estoque do SDK */, payables, dispatch },
  hooks: { onApprovalRequested, onOrdersLate, onReceiptPosted },
})
```

- **Configuração por estabelecimento:** chave `purchases` na tabela `settings`, no mesmo formato da chave `stock`
  (`{ enabled, approval_threshold }`, ex.: `{ "enabled": true, "approval_threshold": "1500.00" }`). Sem limite =
  nenhum pedido precisa de aprovação. Padrão de `enabled`: perguntar ao dono (§9).
- **`catalog`:** antes do estoque do SDK, `SELECT id, name, unit FROM ingredients WHERE establishment_id = $1 AND id
  = ANY($2)`; depois, `recipeModule.useCases.findIngredients.execute({ companyId, ingredientIds })`. Unidades do
  Comandada (`un kg g l ml`) existem no SDK.
- **`stock`** (só com o estoque do SDK): `stockModule.useCases.receiveBatch.execute({ companyId, actorId, input:
  { ingredientId: itemRef, quantity, unit, batchCode, costPerUnit, expiresAt, supplierId, reason, sourceKey } })`. No
  `createStockModule` do Comandada, acrescentar `incoming` e `supplierDirectory` como no README do `purchase-module`
  (Compras vira a fonte dos fornecedores; o cadastro do estoque fica só leitura).
- **`payables`:** `expenseModule.expenses.createExpense` com `kind: 'variable'`, `installments` do pedido,
  `supplier` = nome do fornecedor, `payeeRef` = id do fornecedor, `sourceRef` = `request.sourceRef`
  (`purchase-receipt:<id>`: reenviar não duplica). Categoria: uma "Compras de insumos" por estabelecimento, criada na
  primeira vez (`createCategory`, nome repetido responde `EXPENSE_CATEGORY_NAME_TAKEN`, então ler antes).
- **Baixa da conta → nota paga:** em `infra/expenses/expenseModule.ts`, passar `hooks.onOccurrenceSettled` e
  `onOccurrenceReopened`; quando `expense.sourceRef` começa com `purchase-receipt:`, chamar
  `purchaseModule.useCases.receipts.recordPayment({ companyId, payableRef: expense.id, installmentNumber:
  occurrence.installmentNumber ?? 1, paidAmount: occurrence.paidAmount, paidAt: occurrence.paidAt })`. Os dois
  arquivos se importam; resolver com um `let` preenchido depois (como o README do estoque faz com a ficha) ou com uma
  função `getPurchaseModule()`.

### 5.2 Rotas e permissões

Arquivo novo `modules/purchases/infra/http/PurchaseRoutes.ts`, **cópia do molde de `AccountsPayableRoutes.ts`**
(mesmo `createAccountsPayableHandler`, trocando `isExpenseError` por `isPurchaseError` e o escopo), prefixo
`/purchases`, registrado em `infra/http/server.ts` ao lado de `registerAccountsPayableRoutes`. O resultado `binary`
(exportação XLSX do relatório de gasto) precisa de um ramo no handler; o de contas a pagar recusa `binary` hoje.

Permissão nova `purchases` (`shared/types/index.ts` → `Resource`, e `ALL_RESOURCES` em
`infra/database/seeds/roles-permissions.seed.ts`):

| Ação do Comandada | Escopo do módulo |
|---|---|
| `purchases:read` | `purchase:read` |
| `purchases:write` | `purchase:read`, `purchase:write` (criar, enviar, receber, cancelar) |
| `purchases:manage` | + `purchase:approve` (aprovar e recusar; quem submeteu não aprova o próprio pedido) |

Quem recebe cada ação nos papéis existentes (dono, gerente, cozinha?) é decisão do dono (§9). Rotas `/service/*` não
sobem: o backend chama os use cases direto.

### 5.3 Envio ao fornecedor por WhatsApp

`dispatch = { channels: ['whatsapp'], dispatch: ({ companyId, to, text }) => botMessages.sendText({ establishmentId:
companyId, whatsappNumber: to.phone!, body: text }) }`. Sem `to.phone`, o módulo já responde
`PURCHASE_SUPPLIER_NO_CONTACT` antes de chamar.

Atenção: o `BotMessageProvider` fala pelo número do restaurante, então **o fornecedor vira uma conversa no
atendimento** e, fora da janela de 24 h, a Meta só aceita modelo aprovado (o pedido não é aviso de pedido de cliente;
o `outsideWindow` atual não serve). Até ter um modelo próprio aprovado, ligar só o canal `manual` (o painel mostra o
texto para copiar e "marcar como enviado"). Ponto de parada (§9).

### 5.4 Custo do insumo pela chegada

`onReceiptPosted({ companyId, lines })`: para cada linha com `itemRef` e `landedUnitCost` (já na unidade de estoque,
com frete rateado), atualizar o custo do insumo: `UPDATE ingredients SET cost_per_unit = $1, updated_at = now()` antes
da ficha do SDK, `recipeModule.useCases.updateIngredient.execute` depois. Unidade diferente da do insumo (insumo em `g`,
estoque em `kg`): converter com `convertQuantity` do `recipe-contracts`, ou pular e registrar. Usar `averageCost` em
vez do último é uma linha; qual dos dois é decisão do dono.

### 5.5 Rotinas

- Atrasos: um job diário novo no `FinanceWorker` (mesma fila, `FINANCE_DUE_JOB.SCAN_LATE_PURCHASES`, 8 h) chamando
  `purchaseModule.useCases.jobs.scanLateOrders()`; `onOrdersLate` manda o aviso pelo canal que o Comandada já usa para
  o dono (o mesmo do aviso de vencimento).
- Aprovação: `onApprovalRequested` avisa quem tem `purchases:manage`.

## 6. Painel (web)

- Dependências `recipes-ui`, `purchase-ui` (e `stock-ui`, com o estoque do SDK). `RecipesProvider` com
  `locale="pt-BR"` e `currency="BRL"`, `PurchaseProvider` com uma `PurchaseApi` sobre `/purchases/*` usando o cliente
  HTTP do painel (o mesmo token). Métodos que o papel não pode usar ficam de fora da API: o botão some.
- Página nova "Compras" (`apps/web/src/pages/purchases/`), escondida sem `purchases:read`, com abas: Pedidos
  (`PurchaseOrdersWorkspace`, `dispatchChannels` de `GET /purchases/capabilities`), Sugestão
  (`PurchaseSuggestionWorkspace`, só com a porta `demand`, que entra com o estoque do SDK), Fornecedores
  (`PurchaseSuppliersWorkspace`) e Relatórios (`PurchaseReportsWorkspace`).
- Contas a pagar (`AccountsPayableTab`) não muda: as contas de Compras aparecem lá com o nome do fornecedor.
- Tokens `--arc-*` mapeados para o tema do Comandada, como a adoção da ficha prevê.

## 7. Testes

- `bun run typecheck` e `bun test` em `apps/api` e `apps/web`.
- Integração (banco descartável): pedido acima do limite pede aprovação e quem pediu não aprova; chegada parcial
  deixa o resto "a caminho"; a mesma chegada enviada duas vezes (mesma `idempotencyKey`) grava uma vez; a mesma NF-e
  duas vezes é recusada; conta a pagar com as parcelas do pedido e uma só por chegada; baixa da última parcela deixa a
  nota `paid`, reabrir volta para `partial`/`open`; outro estabelecimento não vê nada (404).
- Com o estoque do SDK: chegada entra uma vez no saldo mesmo com `retry`; o saldo mostra "a caminho" até chegar.
- Painel em 1366 e 375: lista, painel do pedido, conferência de chegada com o XML de uma nota real **anonimizada**.

## 8. Pronto quando

- Um pedido em staging percorre rascunho → aprovação → envio (copiar texto) → duas chegadas → recebido, com a conta
  a pagar parcelada em `/accounts-payable` e o custo do insumo atualizado.
- A chegada com o XML de uma NF-e real preenche itens, lote, validade, frete e parcelas.
- Aviso de atraso e de aprovação chegando pelo canal do Comandada.
- CI verde; revisão final feita.

## 9. Parar e perguntar antes de

- qualquer **deploy** e a migração `0001` do `expense-module` em **staging** ou **produção**;
- o padrão de `purchases.enabled` e o limite de aprovação por estabelecimento;
- quais papéis recebem `purchases:read`, `write` e `manage`;
- ligar o canal WhatsApp ao fornecedor (conversa no atendimento, modelo fora da janela de 24 h);
- custo do insumo pelo **último** preço de chegada ou pela **média** da janela;
- criar fornecedores a partir da lista de nomes dos gastos avulsos (§4);
- aplicar Compras antes da adoção do estoque do SDK (§2, opção 2).

## 10. Prompt de execução

```text
/oh-my-claudecode:autopilot Aplique o módulo de Compras do SDK no Comandada seguindo
adatechnology-packages/docs/adoption/comandada-purchases.md (leia o arquivo inteiro, o README do purchase-module e o
CLAUDE.md do Comandada antes de tocar em código). Trabalhe num worktree novo do Comandada a partir da branch padrão,
sem mexer no checkout principal. Confirme com npm view que purchase-* 0.1.0 e expense-module 0.2.0 estão publicados;
se não, pare e avise. Verifique se a adoção de ficha e estoque (comandada-recipe-stock-coupons.md) já foi aplicada e
siga a §2 conforme o caso.
Fases e modelos:
  Fase 1 (expense-module 0.2.0, runPurchaseMigrations, infra/purchases/purchaseModule.ts, portas catalog/payables,
          hooks do expense → recordPayment) → executor model=sonnet
  Fase 2 (PurchaseRoutes no molde de AccountsPayableRoutes com ramo binary, permissão purchases no Resource e no seed)
          → executor model=sonnet
  T2.x 🧠 papéis × permissões, padrão de purchases.enabled e limite de aprovação → parar e perguntar ao dono
  Fase 3 (onReceiptPosted → custo do insumo, job de atrasos no FinanceWorker, aviso de aprovação; porta stock e
          incoming/supplierDirectory só se o estoque do SDK já estiver ligado) → executor model=sonnet
  T3.x 🧠 último preço ou média; canal WhatsApp ao fornecedor → parar e perguntar ao dono
  Fase 4 (painel §6: página Compras com as quatro abas, PurchaseApi sobre /purchases) → executor model=sonnet
  Fase 5 (passes mecânicos: textos, imports mortos, seeds de teste) → executor model=haiku
  Revisão final → code-reviewer model=sonnet; gate de publicação → opus
Escalada: gate falhou 2x → sobe um nível (haiku→sonnet→opus) e registra em evidence.md.
Cada task fecha com bun run typecheck + bun test (api e web) + commit isolado, evidência em evidence.md.
Pare e pergunte antes de qualquer ponto da seção 9.
```
