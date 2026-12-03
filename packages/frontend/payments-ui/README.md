# @adatechnology/payments-ui

Telas de cobrança avulsa sobre o [`payment-module`](../../backend/payment-module) (`createChargeModule`): lista e detalhe
de cobranças (Pix com QR e copia-e-cola, link de cartão, boleto, balcão), estornos com proposta e aprovação, avisos do
provedor, cartão de quem paga e formulário de conexão do provedor. O pacote não faz `fetch` e não decide permissão: o
host injeta a API e esconde o que a pessoa não pode.

## Instalação

```bash
bun add @adatechnology/payments-ui
```

```ts
import '@adatechnology/payments-ui/styles.css'
```

Os tipos (`Charge`, `Refund`, `WebhookEvent`...) seguem a forma JSON do módulo e vivem no próprio pacote.

## Painel

```tsx
<PaymentsProvider adminApi={paymentsAdminApi} actorId={currentUser.id} labels={{ reference: (value) => `Reserva ${value}` }}>
  <ChargesTable onOpen={(charge) => navigate(`/pagamentos/${charge.id}`)} />
</PaymentsProvider>

<PaymentsProvider adminApi={paymentsAdminApi} actorId={currentUser.id}>
  <ChargeDetail chargeId={chargeId} />
  <WebhookEventsPanel />
</PaymentsProvider>
```

- `PaymentsAdminApi`: só `listCharges` e `getCharge` são obrigatórios. **Método ausente = botão ausente**:
  `resendCharge`, `cancelCharge`, `exportCharges`, `recordDeskCharge`, `uploadReceipt`, `listWebhookEvents`,
  `reprocessWebhookEvent` e os métodos de estorno.
- Lista: busca à esquerda, filtros de situação e tipo, total, colunas ordenáveis, paginação, seleção com ações em massa
  (resumo do que falhou e por quê) e exportação (página atual ou todos do filtro). Celular: cartões.
- Estorno: propor (com teto e saldo), aprovar, enviar, tentar de novo e reconciliar `outcome_unknown`. Quem propôs não
  aprova; sem `actorId` a aprovação fica bloqueada.
- `recordDeskCharge`: só débito, dinheiro e transferência; Pix, cartão e boleto não se registram à mão.

## Quem paga

```tsx
<PaymentsProvider now={() => new Date()}>
  <PayerPaymentCard amountCents={15000} status="pending" expiresAt={charge.expiresAt} pix={charge.pix} paymentUrl={charge.paymentUrl} />
</PaymentsProvider>
```

Mostra valor, prazo regressivo (passou do prazo vira "venceu" sozinho), QR com texto alternativo, copia-e-cola, link de
cartão e boleto.

## Conexão do provedor

```tsx
<ProviderConnectionForm
  providerName="Provedor"
  isConnected
  fields={[{ key: 'token', label: 'Chave de acesso', isSecret: true, isRequired: true, isConfigured: true }]}
  onSave={saveConnection}
  onTest={testConnection}
/>
```

Campo secreto nunca volta preenchido: mostra "Configurado" e só segue no `onSave` se a pessoa digitar valor novo.

## Textos, tema e acessibilidade

- Textos pt-BR por padrão, `locale="en"` disponível; `messages` troca textos pontuais e `labels` troca como referência
  e finalidade aparecem.
- Sem cor própria: tudo sai de variáveis `--apy-*` (`--apy-accent`, `--apy-surface`, `--apy-text`, `--apy-border`,
  `--apy-danger`, `--apy-success`, `--apy-warning`, `--apy-font-body`, `--apy-radius-base`...) com fallback neutro.
- Sem controle nativo de select, checkbox ou número: seleção própria (`listbox`) e máscara de moeda. `renderSelect` troca
  pelo componente do design system do host.
- Pílula para todo valor categórico, tooltip por teclado, foco visível, `role="alert"` nos erros.

## Camada headless

`useChargeList`, `useWebhookEventList`, `useBulkRun`, `useCountdown`, `useCopyToClipboard`, `useAsyncResource`, e as
regras puras `validateRefundAmount`, `remainingRefundableCents`, `canProposeRefund`, `buildTimeline`, `formatCents`.

## Prévia local

`pnpm --filter @adatechnology/payments-ui preview` abre as variações das telas com a API de mentira
(`src/fixtures/fakePaymentsApi.ts`).
