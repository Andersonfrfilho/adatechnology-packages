---
'@adatechnology/payment-contracts': minor
'@adatechnology/asaas-payment-provider': minor
'@adatechnology/payment-module': minor
---

Cartão digitado no app e cartão salvo. `payment-contracts`: `CardPaymentPort` (`tokenizeCard`, `chargeCard` com cartão ou token), `supportsCardPayments`, `CardToken`, `CARD_BRAND`, `CardRefusedError` e `SavedCardNotFoundError`. `asaas-payment-provider`: cobra cartão digitado (à vista ou parcelado) e por token, tokeniza, recusa sem números. `payment-module`: `createSavedCardsModule` com a tabela `payment.saved_cards` (migration 0004): salvar, listar, cartão padrão, remover e resolver o token para cobrar; só token, bandeira, 4 últimos dígitos e validade.
