---
'@adatechnology/stock-contracts': minor
'@adatechnology/stock-module': minor
'@adatechnology/stock-ui': minor
---

Plugues para o módulo de Compras, todos opcionais: `sourceKey` idempotente no `receiveBatch`; porta `incoming` (saldo
com "a caminho", projetado e data prevista; `onBelowMinimum` com `incomingQuantity`); porta `supplierDirectory` (Compras
é a fonte dos fornecedores, cadastro local responde 409 e espelha o fornecedor usado com o mesmo id). `stock-ui` mostra
a coluna "A caminho" quando o saldo traz o dado.
