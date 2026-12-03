---
'@adatechnology/payment-module': minor
---

Cobranças avulsas: `createChargeModule` (criação idempotente e serializada por chave, registro de balcão, caução, estorno com proposta → aprovação → envio e `outcome_unknown`), webhook idempotente processado na fila durável com status monotônico e ganchos `onChargeApproved/Failed/Refunded/Authorized`, `createChargeRoutes`, helpers de teste e migration `0002_payment_charges`. A API de assinaturas não muda.
