# @adatechnology/asaas-payment-provider

Plugin Asaas (API v3) do trio de pagamentos (`payment-contracts`). Gera cobrança avulsa e traduz o webhook.

- **Pix**: `createCharge({ kind: 'pix', ... })` devolve copia-e-cola, QR em base64 e link da fatura.
- **Boleto**: `kind: 'boleto'` devolve PDF, linha digitável e código de barras. Exige `payer.document`.
- **Link de cartão**: `kind: 'payment_link'` cria um link de pagamento só de cartão (`/paymentLinks`); com
  `maxInstallments > 1` a pessoa escolhe até N parcelas. O número do cartão nunca passa pelo seu servidor.
- **Estorno**: `refundCharge({ paymentId, amount?, idempotencyKey })`, total ou parcial (`POST /payments/:id/refund`).
- **Cancelar**: `cancelCharge({ id })` apaga o pagamento (`pay_...`) ou o link (id numérico).
- **Pré-autorização (caução)**: `preAuthorize` + `captureCharge`, com token de cartão (ver limites).
- **Webhook**: `parseWebhook({ headers, rawBody })` confere `asaas-access-token` (digests de tamanho fixo,
  fail-closed sem token) e devolve o evento normalizado. `eventId` é o id do evento do Asaas.
- **Uma instância por conta**: a chave de API é de quem recebe.

```ts
import { createAsaasPaymentProvider } from '@adatechnology/asaas-payment-provider'

const provider = createAsaasPaymentProvider({
  apiKey: company.asaasApiKey, // $aact_prod_... em production, $aact_hmlg_... em sandbox
  environment: 'production',
  webhookToken: company.asaasWebhookToken,
})

const charge = await provider.createCharge({
  kind: 'pix',
  amount: { cents: 5790, currency: 'BRL' },
  reference: order.id,
  description: `Pedido #${order.number}`,
  idempotencyKey: `order-${order.id}-pix`,
  expiresAt: new Date(Date.now() + 30 * 60_000),
  payer: { name: customer.name, document: customer.cpf },
})

// no webhook (rota POST do host, com o corpo cru)
const event = await provider.parseWebhook({ headers, rawBody })
if (event.type === 'payment_approved') markPaid(event.customerRef)
```

## Configuração

Validada com zod. A chave precisa combinar com o ambiente (`$aact_hmlg_` no sandbox, `$aact_prod_` em produção),
senão `PaymentConfigInvalidError` (a mensagem nunca repete a chave). `fetch` e `clock` podem ser injetados.

## Idempotência

O Asaas só tem um campo de referência. O plugin grava `externalReference = "<reference>#<idempotencyKey>"` e,
antes de criar, procura por esse valor: repetir `createCharge` devolve a cobrança que já existe. A chave de
idempotência não pode conter `#`. No webhook, `customerRef` é a parte `<reference>`. Pagamento de link de cartão
não carrega o `externalReference`; o plugin lê a referência no link (`GET /paymentLinks/:id`).

## Erros

`AsaasTemporaryError` (rede, 408, 429, 5xx, resposta fora do formato) e `AsaasPermanentError` (chave errada, dado
inválido, regra do Asaas), ambos com `isTemporary`, `httpStatus` e `providerCodes`, para a fila decidir o retry.
A mensagem leva só o status e as descrições do Asaas, sem a chave, sem o corpo enviado e com e-mail/CPF mascarados.

## Limites do Asaas

- **Pix e boleto vencem por dia** (`dueDate`), não por hora: `expiresAt` vale até o fim do dia em Brasília.
- **Pré-autorização** (`authorizeOnly`) aceita só cartão ou token de cartão (`cardToken`): o token é emitido
  pelo Asaas (tokenização), fora deste pacote. `payerIp` é o IP de quem compra.
- **Captura é sempre do valor inteiro**: `captureAuthorizedPayment` não recebe valor, e `captureCharge` com
  `amount` diferente do reservado falha com `AsaasPermanentError` sem capturar. Liberar o limite é `cancelCharge`.
- **Estorno sem idempotência**: o Asaas não aceita chave; não repita `refundCharge` às cegas (consulte o
  pagamento antes). O estorno parcial não muda o status e o evento é `ignored` (`PAYMENT_PARTIALLY_REFUNDED`).
- O payload do webhook não traz e-mail nem nome do pagador: `event.customer` vem nulo (nada de PII).
- Cliente criado com `notificationDisabled: true`: as mensagens ao pagador são do host.

## Testes

`bun test`: API simulada com `fetch` injetado. A fumaça contra o sandbox (`AsaasSandbox.smoke.test.ts`) só roda
com `ASAAS_SANDBOX_API_KEY` no ambiente; sem ela é pulada.
