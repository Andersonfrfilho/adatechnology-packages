# @adatechnology/payment-module

Pagamentos e assinaturas plugáveis: banco, webhook idempotente, plano da pessoa, checkout, cancelamento
e painel, atrás de provedores que você pluga.

```ts
import { createPaymentModule, createPaymentRoutes, runPaymentMigrations } from '@adatechnology/payment-module'
import { createHotmartPaymentProvider, readHotmartOfferCode } from '@adatechnology/hotmart-payment-provider'

const monthlyUrl = process.env.HOTMART_CHECKOUT_URL_MONTHLY!

const payments = createPaymentModule({
  db,
  config: {
    plans: [
      { code: 'free', name: 'Gratuito', interval: 'none', features: [], offers: [], isFree: true },
      {
        code: 'premium_monthly',
        name: 'Premium mensal',
        interval: 'month',
        features: ['premium'],
        offers: [{ provider: 'hotmart', offerCode: readHotmartOfferCode(monthlyUrl)!, checkoutUrl: monthlyUrl }],
      },
    ],
  },
  providers: [createHotmartPaymentProvider({ hottok: process.env.HOTMART_HOTTOK ?? '' })],
  customers, // CustomerResolverPort do host
})

const routes = createPaymentRoutes({ module: payments })
await payments.useCases.requireFeature({ customerRef: userId }, 'premium') // 402 sem o plano
```

Provedor novo: implemente `PaymentProviderPort` de `@adatechnology/payment-contracts`. Testes:
`@adatechnology/payment-module/testing` (`createInMemoryPaymentStore`, `createFakePaymentProvider`).

## Cobranças avulsas (Pix, link de cartão, boleto, balcão, caução)

Ao lado das assinaturas, sem mudar a API delas. O módulo guarda a cobrança por uma `reference` OPACA do host
(`reservation:<id>`, `order:<id>`) e um `purpose` livre (`deposit`, `balance`...): nada de reserva ou pedido aqui.
Migration nova `0002_payment_charges` (tabelas `charges`, `charge_refunds`, `payment_webhook_events`); rode
`runPaymentMigrations` como antes.

```ts
import { createChargeModule, createChargeRoutes } from '@adatechnology/payment-module'
import { createAsaasPaymentProvider } from '@adatechnology/asaas-payment-provider'

const charges = createChargeModule({
  db,
  // A credencial é da empresa: o HOST decifra (secret-envelope) e devolve o provedor. O módulo nunca guarda chave.
  resolveProvider: async ({ tenantKey, provider }) =>
    provider === 'asaas' ? createAsaasPaymentProvider(await loadAsaasConfig(tenantKey)) : undefined,
  // Fila durável (`job-queue-module`). Sem ela, o webhook é tratado na própria requisição.
  queue: { schedule: (params, options) => jobs.queue.schedule(params, options) },
  hooks: {
    onChargeApproved: ({ charge, eventId }) => confirmReservation(charge.reference, eventId), // idempotente pelo eventId
    onChargeFailed: ({ charge }) => releaseHold(charge.reference),
    onChargeRefunded: ({ charge }) => markRefunded(charge.reference), // também chargeback (`charge.status`)
    onChargeAuthorized: ({ charge }) => markDepositHeld(charge.reference),
  },
})
// A fila precisa dos handlers e o módulo precisa da fila: crie a fila com `charges.jobHandlers` (fachada acima).
const jobs = createJobQueueModule({ db, handlers: { ...charges.jobHandlers } })

const { charge } = await charges.useCases.createCharge({
  provider: 'asaas',
  kind: 'pix',
  amount: { cents: 15000, currency: 'BRL' },
  reference: `reservation:${id}`,
  purpose: 'deposit',
  description: 'Sinal da reserva',
  idempotencyKey: `reservation-${id}-deposit`,
  expiresAt,
  payer: { name, email },
})
```

| Caso de uso                                                                                                 | O que faz                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createCharge`                                                                                              | Cria no provedor e grava. **Serializada por `idempotencyKey`** (advisory lock): repetir ou chamar em paralelo devolve a mesma cobrança e fala **uma vez** com o provedor. Mesma chave com outro valor/tipo/referência: `PAYMENT_CHARGE_CONFLICT`. |
| `cancelCharge`                                                                                              | Pendente ou pré-autorizada vira `failed` (motivo `cancelled`).                                                                                                                                                                                    |
| `recordManualCharge`                                                                                        | Balcão: `debit`, `cash` ou `transfer`, com `recordedBy` e comprovante opcional (`receiptObjectKey` do bucket do host). Pix/cartão/boleto à mão: `PAYMENT_CHARGE_VALIDATION` (400).                                                                |
| `preAuthorize` / `captureCharge`                                                                            | Caução, quando o provedor suporta. O token do cartão não é guardado.                                                                                                                                                                              |
| `proposeRefund` → `approveRefund` → `sendRefund`                                                            | Estorno em duas mãos: quem propôs não aprova (`PAYMENT_REFUND_SAME_ACTOR`). Quem **pode** propor/aprovar é permissão do host; o módulo grava os dois atores. Parcial ou total, com teto no que resta devolver.                                    |
| `retryRefund` / `reconcileRefund`                                                                           | `failed` volta a aprovado e tenta de novo; `outcome_unknown` é reconciliado **só pela equipe**, repetindo a chamada com a mesma chave.                                                                                                            |
| `getCharge` / `listByReference` / `listRefunds`                                                             | Status visível (a tela da área lê daqui).                                                                                                                                                                                                         |
| `ingestWebhook`                                                                                             | Autentica pelo provedor (`parseWebhook`), grava o aviso uma vez (`provider` + `event_id`, com hash do corpo; o corpo cru não é guardado) e enfileira. Responde rápido.                                                                            |
| `reprocessWebhookEvent`, `reprocessFailedWebhookEvents`, `recoverPendingWebhookEvents`, `listWebhookEvents` | Reprocesso por item e em lote (com resumo do que falhou) e a rotina de recuperação para chamar do cron.                                                                                                                                           |

**Status só avança** (`pending < authorized < failed < approved < refunded < chargeback`): aprovada não volta a
pendente, e um "falhou" atrasado não derruba um pagamento que já caiu. Um pagamento que cai depois da expiração
(`failed → approved`) vale.

**Ganchos** rodam depois do commit, uma vez por mudança de status. O aviso é gravado como `applied` na mesma transação
da mudança; se o host lançar erro, o aviso fica sem `hooked_at` e o job (ou o reenvio do provedor) chama o gancho de
novo: **at-least-once, o host dedupa por `eventId`** (`local:<operação>:<id>` quando a mudança nasceu de uma chamada
daqui, como capturar ou estornar).

**Aviso antes da cobrança** (o provedor é mais rápido que o `INSERT`): o aviso fica `unmatched` e o job falha para a
fila repetir com backoff; esgotadas as tentativas, `reprocessFailedWebhookEvents` retoma.

**Estorno sem resposta**: `OUTCOME_UNKNOWN` (ou qualquer erro que não seja do provedor) grava `outcome_unknown` e nunca
reenvia sozinho; erro temporário (`PROVIDER_UNAVAILABLE`) mantém o estorno `approved` e propaga para o host repetir.

**Pool de conexões**: o lock por chave segura uma conexão e o trabalho dentro dele usa outra. O store limita as trancas
simultâneas do processo (`new DrizzleChargeStore(db, { maxConcurrentLocks })`, padrão 4); mantenha o pool com pelo
menos `2 × maxConcurrentLocks` conexões.

**Rotas** (`createChargeRoutes`): só o webhook público (`POST /charges/webhooks/:provider`, exige `rawBody`; `tenantKeyOf`
escolhe a empresa) e leitura de status com o escopo `payments:read`. Criar, cancelar e estornar não têm rota: o host
checa permissão e de quem é a cobrança (BOLA) e chama os casos de uso.

Testes: `createInMemoryChargeStore` e `createFakeChargeProvider` em `@adatechnology/payment-module/testing`.
`PAYMENT_TEST_DATABASE_URL` liga os testes de integração contra Postgres.

Veja `.specs/features/payment-trio/spec.md`.
