---
"@adatechnology/payment-contracts": minor
"@adatechnology/stripe-payment-provider": minor
---

Cartão salvo com o cartão digitado no elemento do provedor: porta `EmbeddedSavedCardPort` (`prepareCardSaving`, `savedCardOf`, `payWithSavedCard`, `forgetSavedCard`) e guard `supportsEmbeddedSavedCards` no contracts, implementada na Stripe (cliente sem dado pessoal, `setup_future_usage`, confirmação da mesma PaymentIntent com o `pm_...`, 3DS devolvido ao navegador e detach).
