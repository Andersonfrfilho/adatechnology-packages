---
"@adatechnology/payment-contracts": minor
"@adatechnology/payment-module": minor
"@adatechnology/stripe-payment-provider": minor
---

Novo `stripe-payment-provider` (cartão, Apple Pay e Google Pay no Payment Element, Pix, boleto, caução, estorno, webhook `Stripe-Signature` relido na API e `getPaymentDetails` com taxa e líquido). Contratos: cobrança `embedded` com `clientSecret`, `resumeCharge`/`supportsResume` e `ChargePayer.address`. Módulo: `ChargeResult.embedded` e `resumeEmbeddedCharge` (o segredo nunca é guardado).
