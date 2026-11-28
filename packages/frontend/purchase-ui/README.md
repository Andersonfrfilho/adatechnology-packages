# @adatechnology/purchase-ui

Telas de Compras em React, por cima das peças e dos tokens do [`recipes-ui`](../recipes-ui) (mesmo idioma, moeda e
estilo). A API é injetada: o host implementa `PurchaseApi` sobre as rotas do `purchase-module`, e **método ausente =
botão ausente** (sem `approveOrder`, ninguém aprova por esta tela; sem `previewNfe`, sem importar XML).

```tsx
import '@adatechnology/recipes-ui/styles.css'
import '@adatechnology/purchase-ui/styles.css'
import { RecipesProvider } from '@adatechnology/recipes-ui'
import { PurchaseOrdersWorkspace, PurchaseProvider, PurchaseSuggestionWorkspace } from '@adatechnology/purchase-ui'

<RecipesProvider api={recipesApi} locale="pt-BR" currency="BRL">
  <PurchaseProvider api={purchaseApi}>
    <PurchaseOrdersWorkspace dispatchChannels={capabilities.dispatchChannels} />
  </PurchaseProvider>
</RecipesProvider>
```

| Componente | O que faz |
|---|---|
| `PurchaseOrdersWorkspace` | lista com busca, situação, "só atrasados", paginação; abre o pedido e o pedido novo |
| `PurchaseOrderPanel` | linhas, o que falta chegar, totais, ações da situação (aprovar, recusar, enviar, receber, encerrar, cancelar, repetir) e chegadas com "tentar de novo" |
| `NewOrderDialog` | fornecedor, itens do catálogo dele (preço sugerido = último pago) ou avulsos, previsão |
| `SendOrderDialog` | texto pronto, canais ligados no host, copiar e marcar como enviado |
| `ReceiveOrderForm` | conferência parcial com lote, validade, preço, motivo da diferença, frete, parcelas e importação do XML da NF-e |
| `PurchaseSuggestionWorkspace` | sugestão por fornecedor, marca e cria os rascunhos |
| `PurchaseSuppliersWorkspace` | fornecedores com condição de pagamento, prazo e pedido mínimo |
| `PurchaseReportsWorkspace` | gasto por fornecedor/item/mês e entrega dos fornecedores |

As funções do rascunho de chegada (`buildReceiveRows`, `applyNfePreview`, `rowDivergence`, `toReceiveInput`) são
exportadas para quem quiser montar a conferência com o próprio design system.
