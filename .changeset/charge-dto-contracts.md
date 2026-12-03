---
'@adatechnology/payment-contracts': minor
---

DTOs HTTP das cobranças: `ChargeDto`, `RefundDto`, `ChargeWithRefundsDto` (datas em ISO, sem `tenantKey`, chaves de idempotência nem ids do provedor, com `paymentMethod`; `hasReceipt` no lugar da chave do comprovante e `lastErrorCode` no lugar do texto do erro) e as constantes `CHARGE_RECORD_KIND` (inclui `desk`), `CHARGE_RECORD_STATUS`, `REFUND_RECORD_STATUS` `REFUND_RECORD_STATUS_VALUES`, `REFUND_PROVIDER_REJECTED_CODE` e `MANUAL_CHARGE_METHOD`. O `CHARGE_KIND` do provedor não muda.
