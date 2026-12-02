# @adatechnology/asaas-payment-provider

Plugin Asaas (API v3) do trio de pagamentos (`payment-contracts`). Gera cobrança avulsa e traduz o webhook.

- **Pix**: `createCharge({ kind: 'pix', ... })` devolve copia-e-cola, QR em base64 e link da fatura.
- **Boleto**: `kind: 'boleto'` devolve PDF, linha digitável e código de barras. Exige `payer.document`.
- **Link de cartão**: `kind: 'payment_link'` cria um link de pagamento só de cartão (`/paymentLinks`); com
  `maxInstallments > 1` a pessoa escolhe até N parcelas. O número do cartão nunca passa pelo seu servidor.
- **Estorno**: `refundCharge({ paymentId, amount?, idempotencyKey })`, total ou parcial (`POST /payments/:id/refund`).
  Lê antes (`GET /payments/:id/refunds`): a chave vai na `description` do estorno e uma repetição com a mesma
  chave devolve o estorno que já existe. Valor acima do saldo devolvível é recusado antes de escrever.
- **Cancelar**: `cancelCharge({ id })` apaga o pagamento ou o link. O `Charge.id` de link vem como `link:<id>`
  e o `cancelCharge` decodifica; o id de pagamento (`pay_...`) segue sem prefixo.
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

## Idempotência e concorrência

O Asaas só tem um campo de referência. O plugin grava `externalReference = "<reference>#<idempotencyKey>"` (no
máximo 100 caracteres; o Asaas não documenta o limite) e, antes de criar, procura por esse valor: repetir
`createCharge` devolve a cobrança que já existe. A chave não pode conter `#`. No webhook, `customerRef` é a parte
`<reference>`. Pagamento de link de cartão não carrega o `externalReference`; o plugin lê a referência no link
(`GET /paymentLinks/:id`); se o link não existir mais, o evento segue válido com `customerRef` nulo.

**"Procurar e depois criar" não é atômico.** O host precisa serializar as chamadas por chave de idempotência (o
produto faz isso pela fila, um job por vez por chave). Duas chamadas simultâneas com a mesma chave podem criar
duas cobranças. Achou cobrança existente com valor ou tipo diferentes? `PaymentChargeConflictError`, nunca devolve.

## Erros

Todos com `httpStatus`, `isTemporary` e `providerCodes`; a mensagem leva só o status e as descrições do Asaas,
sem a chave, sem o corpo enviado e com e-mail/CPF mascarados.

| Erro | Código | Quando | O que o host faz |
|---|---|---|---|
| `AsaasTemporaryError` | `PAYMENT_PROVIDER_UNAVAILABLE` | leitura/criação com busca prévia: rede, 408, 429, 5xx, resposta fora do formato | repete (`isTemporaryPaymentError`) |
| `AsaasOutcomeUnknownError` | `PAYMENT_OUTCOME_UNKNOWN` | escrita (estorno, captura, cancelar) sem resposta confiável: rede, tempo esgotado, 408, 429, 5xx | **não** é temporário: repete a mesma chamada com a mesma chave (estorno e captura conferem o estado antes) |
| `AsaasPermanentError` | `PAYMENT_PROVIDER_NOT_CONFIGURED` (401/403) ou `PAYMENT_CONFIG_INVALID` | chave errada, dado inválido, regra do Asaas | corrige o pedido |
| `PaymentChargeConflictError` | `PAYMENT_CHARGE_CONFLICT` | chave de idempotência já usada com outro valor/tipo | corrige a chave |

Toda chamada tem timeout (30 s; 60 s no POST que processa cartão, como o Asaas exige).

## Limites do Asaas

- **Pix e boleto vencem por dia** (`dueDate`), não por hora: `expiresAt` vale até o fim do dia em Brasília.
- **Pré-autorização** (`authorizeOnly`) aceita só token de cartão (`cardToken`): o token é emitido pelo Asaas
  (tokenização), fora deste pacote. `payerIp` é o IP de quem compra. O pagamento fica com status `AUTHORIZED`
  (`Charge.status: 'authorized'`; webhook `PAYMENT_AUTHORIZED` → `payment_authorized`).
- **A reserva se desfaz sozinha** em 3 dias (configurável de 3 a 7 na conta; até 25 para alguns MCC). **Não está
  verificado** que `cancelCharge` (`DELETE /payments/:id`) libere o limite antes disso.
- **Captura é sempre do valor inteiro**: `captureAuthorizedPayment` não recebe valor, e `captureCharge` com
  `amount` diferente do reservado falha com `AsaasPermanentError` sem capturar. Pagamento já capturado devolve o
  estado sem capturar de novo; fora de `AUTHORIZED` (expirado, cancelado) a captura é recusada.
- **A chave do estorno aparece na `description`** (comprovante): use chave sem dado pessoal. O estorno parcial
  não muda o status e o evento é `ignored` (`PAYMENT_PARTIALLY_REFUNDED`).
- **Status**: `OVERDUE` (vencida) fica `pending`, não é final; `DUNNING_RECEIVED` é `approved`; status que o
  plugin não conhece ficam `pending`.
- O payload do webhook não traz e-mail nem nome do pagador: `event.customer` vem nulo (nada de PII).
- Cliente criado com `notificationDisabled: true`: as mensagens ao pagador são do host.

## Testes

`bun test`: API simulada com `fetch` injetado. A fumaça contra o sandbox (`AsaasSandbox.smoke.test.ts`) só roda
com `ASAAS_SANDBOX_API_KEY` no ambiente; sem ela é pulada.
