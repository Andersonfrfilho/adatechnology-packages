---
'@adatechnology/payment-module': minor
---

Correção de segurança: as rotas `GET /admin/charges` e `GET /admin/charges/:id` deixavam de espalhar o `StoredCharge`/`StoredRefund` inteiro e vazavam `tenantKey`, `idempotencyKey`, `providerChargeId`, `providerPaymentId` e `providerRefundId`. Agora respondem com DTO (`toChargeDto`, `toRefundDto`, `toChargeWithRefundsDto`, exportados). O formato do `data` muda: datas viram texto ISO e os campos internos somem; quem lia esses campos deve parar de depender deles.
