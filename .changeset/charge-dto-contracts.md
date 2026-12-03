---
'@adatechnology/payment-contracts': minor
---

DTOs HTTP das cobranças: `ChargeDto`, `RefundDto`, `ChargeWithRefundsDto` (datas em ISO, sem `tenantKey`, chaves de idempotência nem ids do provedor, com `paymentMethod`) e as constantes `CHARGE_RECORD_KIND` (inclui `desk`), `CHARGE_RECORD_STATUS`, `REFUND_RECORD_STATUS` e `MANUAL_CHARGE_METHOD`. O `CHARGE_KIND` do provedor não muda.
