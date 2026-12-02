---
'@adatechnology/payment-contracts': minor
---

Evolução aditiva da cobrança avulsa: `CHARGE_KIND.BOLETO` (com `Charge.boleto`), `maxInstallments` no link de pagamento, `payer.document` e `payer.isForeign`, as capacidades opcionais `preAuthorize`/`captureCharge` (caução no cartão, com `supportsPreAuthorization`) e os erros `PaymentProviderUnavailableError` (seguro de repetir), `PaymentOutcomeUnknownError` e `PaymentChargeConflictError`, com `isTemporaryPaymentError`. Estorno parcial já existia em `refundCharge`.

Novos membros de enum: `CHARGE_STATUS.AUTHORIZED`, `PAYMENT_EVENT_TYPE.PAYMENT_AUTHORIZED` e três valores em `PAYMENT_ERROR_CODE`. Quem faz `switch` exaustivo sobre eles precisa tratar os novos casos; `nextSubscriptionStatus` já trata `payment_authorized` como `payment_pending`.
