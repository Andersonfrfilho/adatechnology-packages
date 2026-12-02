---
'@adatechnology/payment-contracts': minor
---

Evolução aditiva da cobrança avulsa: `CHARGE_KIND.BOLETO` (com `Charge.boleto`), `maxInstallments` no link de pagamento, `payer.document` e `payer.isForeign`, `CHARGE_STATUS.AUTHORIZED` e as capacidades opcionais `preAuthorize`/`captureCharge` (caução no cartão, com `supportsPreAuthorization`). Estorno parcial já existia em `refundCharge`. Mercado Pago e Hotmart seguem compilando sem mudança.
