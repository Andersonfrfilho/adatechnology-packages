---
'@adatechnology/payment-module': minor
---

Correção de segurança: as rotas `GET /admin/charges` e `GET /admin/charges/:id` deixavam de espalhar o `StoredCharge`/`StoredRefund` inteiro e vazavam `tenantKey`, `idempotencyKey`, `providerChargeId`, `providerPaymentId` e `providerRefundId`. Agora respondem com DTO (`toChargeDto`, `toRefundDto`, `toChargeWithRefundsDto`, exportados). O formato do `data` muda: datas viram texto ISO e os campos internos somem; quem lia esses campos deve parar de depender deles.

O DTO não expõe `receiptObjectKey` (vira `hasReceipt`; o host entrega o arquivo por rota própria com URL assinada) nem `lastError` (vira `lastErrorCode`). Migration aditiva `0003_payment_refund_error_code` (coluna anulável `charge_refunds.last_error_code`, com rollback anotado). Requer a versão do `@adatechnology/payment-contracts` do mesmo release.
