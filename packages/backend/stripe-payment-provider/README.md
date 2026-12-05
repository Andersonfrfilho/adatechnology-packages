# @adatechnology/stripe-payment-provider

Plugin Stripe do trio de pagamentos (`payment-contracts`). Cada cobrança é uma PaymentIntent da conta que recebe.

- **Cartão, Apple Pay e Google Pay**: `createCharge({ kind: 'embedded', ... })` cria a intenção com o valor do servidor e devolve `embedded.clientSecret`. O navegador monta o Payment Element com a chave pública e confirma: o número do cartão vai direto para a Stripe, nunca para o host (escopo PCI mínimo). Apple Pay exige registrar o domínio na Stripe (`/.well-known/apple-developer-merchantid-domain-association`).
- **Pix**: `createCharge({ kind: 'pix', ... })` confirma no servidor e devolve o copia-e-cola e a página de instruções (expira de 60 s a 14 dias).
- **Boleto**: `createCharge({ kind: 'boleto', ... })` exige nome, e-mail, CPF/CNPJ e endereço; devolve linha digitável, PDF e a página do boleto.
- **Caução**: `preAuthorize({ cardToken: 'pm_...' })` com `capture_method=manual`; `captureCharge` captura tudo ou parte; `cancelCharge` libera.
- **Estorno**: `refundCharge({ paymentId: 'pi_...', amount? })`, total ou parcial.
- **Webhook**: confere `Stripe-Signature` sobre o corpo cru (tolerância de 5 min) e lê o estado em `GET /v1/payment_intents/:id`. `eventId` = `<intent>:<estado>`.
- **Conferência e caixa**: `getPaymentDetails({ id })` traz estado, valor recebido, estornado, contestação, meio e taxa/líquido/data do repasse.

```ts
import { createStripePaymentProvider } from '@adatechnology/stripe-payment-provider'

const provider = createStripePaymentProvider({ secretKey: company.stripeSecretKey, webhookSecret: company.stripeWebhookSecret })
const charge = await provider.createCharge({
  kind: 'embedded',
  amount: { cents: 150000, currency: 'BRL' },
  reference: `reservation:${reservation.id}`,
  description: `Reserva ${reservation.code}`,
  idempotencyKey: `reservation-${reservation.id}-full`,
  expiresAt: new Date(Date.now() + 86_400_000),
})
// entregue só charge.embedded.clientSecret ao navegador
```

Testes: `bun test` (API simulada com `fetch` injetado; nada fala com a Stripe).
