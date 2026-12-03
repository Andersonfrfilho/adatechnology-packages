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

Os tipos de cobrança e estorno (`Charge`, `Refund`, `ChargeDetailData`) são os DTOs do `payment-module`
(`ChargeDto`, `RefundDto`, `ChargeWithRefundsDto` de `@adatechnology/payment-contracts`, dependência do pacote): a forma
JSON que o módulo entrega é a única fonte. Só os tipos de tela (`Paginated`, filtros, `WebhookEvent`) vivem aqui.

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
- `proposeRefund` recebe `idempotencyKey`: uma chave nova por abertura do formulário (renovada depois do sucesso), para
  repetir o envio nunca criar dois estornos. O host a repassa ao caso de uso `proposeRefund` do módulo.
- Link de pagamento: com `paymentMethod` `credit_card` ou `debit_card` a lista e o detalhe mostram "Cartão de crédito
  (link)" ou "Cartão de débito (link)"; sem ele, "Link de cartão".
- Parcelas ainda não aparecem na tela (o DTO não as traz): fica para uma próxima entrega.
- Lista: busca à esquerda, filtros de situação e tipo, total, colunas ordenáveis, paginação, seleção com ações em massa
  (resumo do que falhou e por quê) e exportação (página atual ou todos do filtro). Celular: cartões.
- Erro do estorno: a tela mostra o texto do `lastErrorCode` (pt-BR/en); código desconhecido vira a mensagem genérica, nunca texto cru do servidor.
- Comprovante: `hasReceipt` + `getReceiptUrl(chargeId)` do host (URL assinada); sem o método, só o aviso "Comprovante anexado".
  A aba abre no clique (popup não é bloqueado) e só aceita URL `http(s)`. O bucket recebe no `Referer` só a origem do
  painel com a política `strict-origin-when-cross-origin` (o pacote não a define: é do host; nunca sirva o painel com
  `unsafe-url`). Com o popup bloqueado, o link de reserva vai com `noreferrer` e não manda `Referer`.
- Estorno: propor (com teto e saldo), aprovar, enviar, tentar de novo e reconciliar `outcome_unknown`. Quem propôs não
  aprova; sem `actorId` a aprovação fica bloqueada.
- `recordDeskCharge`: só débito, dinheiro e transferência; Pix, cartão e boleto não se registram à mão.

### O que o `payment-module` serve e o que o host constrói

O `payment-module` tem **duas rotas** (`createChargeRoutes`): `GET /charges/admin/charges?reference=` e
`GET /charges/admin/charges/:id`. Estornos e cancelamento existem como **casos de uso** (`module.useCases.*`) que o host
chama dentro da própria rota, depois de checar permissão e de quem é a cobrança. O resto o host constrói.

| Método de `PaymentsAdminApi`                                    | O módulo serve?                                                                       | Como o host entrega                                                                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `listCharges`                                                   | Em parte: só `GET /admin/charges?reference=` (sem paginação, busca, filtro nem ordem) | Host: rota paginada com filtros e ordem; para a tela da reserva basta a rota do módulo                                                 |
| `getCharge`                                                     | Sim: `GET /admin/charges/:id` (cobrança + estornos, como DTO)                         | Rota do módulo; `timeline` é opcional e do host                                                                                        |
| `resendCharge`                                                  | Não                                                                                   | Host: reenviar o link ou a notificação ao pagador                                                                                      |
| `cancelCharge`                                                  | Caso de uso `cancelCharge`                                                            | Host: rota que checa permissão e chama o caso de uso                                                                                   |
| `proposeRefund`                                                 | Caso de uso `proposeRefund`                                                           | Host: rota que repassa `idempotencyKey` e `proposedBy`                                                                                 |
| `approveRefund`, `sendRefund`, `retryRefund`, `reconcileRefund` | Casos de uso do módulo                                                                | Host: uma rota por operação, com a permissão de cada uma                                                                               |
| `recordDeskCharge`                                              | Caso de uso `recordManualCharge`                                                      | Host: rota com permissão e `recordedBy`                                                                                                |
| `getReceiptUrl`                                                 | Não                                                                                   | Host: rota que devolve URL assinada de vida curta do comprovante (opcional: sem ela, o botão "Ver comprovante" some e fica só o aviso) |
| `uploadReceipt`                                                 | Não                                                                                   | Host: upload para o bucket privado do ambiente                                                                                         |
| `exportCharges`                                                 | Não                                                                                   | Host: CSV/Excel de "esta página" e de "todos do filtro"                                                                                |
| `listWebhookEvents`, `reprocessWebhookEvent`                    | Não há listagem de avisos                                                             | Host: lê a tabela de avisos e chama o reprocesso do módulo                                                                             |

Os métodos são opcionais: o que o host não implementa some da tela.

### Contrato do host para `listWebhookEvents`

O `payment-module` não serve rota de avisos: o host monta o DTO e **é ele quem produz o motivo**. A tela nunca mostra texto
cru do servidor (`lastError` fica para o log), então o motivo só aparece se vier estruturado:

- `lastErrorCode`: o host deve enviar o código quando o aviso falhou. Códigos conhecidos: `AMOUNT_MISMATCH` (com
  `expectedAmountCents` e `receivedAmountCents` em centavos; sem os dois cai no motivo genérico) e `CHARGE_NOT_FOUND`.
- Sem `lastErrorCode` (ou com código desconhecido), o painel mostra o motivo genérico ("sem detalhes"), mesmo com `lastError`.
- `providerEventType` conhecido (`payment.approved`, `refund.updated`, ...) vira rótulo; desconhecido vira "Aviso do provedor".

Para outros códigos e tipos, o host troca o texto por `labels` (já localizado; `undefined` cai no padrão do pacote):

```tsx
<PaymentsProvider
  labels={{
    webhookType: (providerEventType) => (providerEventType === 'pix.received' ? 'Pix recebido' : undefined),
    webhookReason: (event) => (event.lastErrorCode === 'EXPIRED' ? 'Cobrança expirada' : undefined),
  }}
/>
```

## Quem paga

```tsx
<PaymentsProvider now={() => new Date()}>
  <PayerPaymentCard
    amountCents={15000}
    status="pending"
    expiresAt={charge.expiresAt}
    pix={charge.pix}
    paymentUrl={charge.paymentUrl}
  />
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
- Sem cor própria e **sem fallback em hex**: o host precisa definir as variáveis `--apy-*` no escopo das telas (ou
  apontá-las para os tokens do design system dele, ex.: `--apy-accent: var(--brand-primary)`). Cores obrigatórias:
  `--apy-surface`, `--apy-text`, `--apy-muted`, `--apy-border`, `--apy-accent`, `--apy-on-accent`, `--apy-danger`,
  `--apy-success`, `--apy-warning`, `--apy-refunded`, `--apy-chargeback`. Opcionais: `--apy-stripe`, `--apy-font-body`,
  `--apy-font-title`, `--apy-radius-base`, `--apy-space-base`, `--apy-motion-fast`. Sem elas a cor cai no padrão do navegador.
  Única cor fixa: o fundo branco do QR (precisa de contraste para ler). `preview/preview.css` mostra um conjunto completo.
- Sem controle nativo de select, checkbox ou número: seleção própria (`listbox`) e máscara de moeda. `renderSelect` troca
  pelo componente do design system do host.
- Caixa de seleção da casa (`Checkbox`): o `input[type=checkbox]` real cobre a área de toque (32px no desktop, 44px no
  celular) sem aparência própria e a caixa desenhada usa as cores do tema. Aceita `isIndeterminate` (o "selecionar todos"
  com só alguns marcados mostra o traço, o leitor anuncia "parcialmente marcado" e o clique limpa a seleção), `isDisabled`,
  `id` e `name`. `onChange` não recebe o evento: o valor novo é de quem controla `isChecked`. Grupos curtos (Débito/Dinheiro/Transferência)
  são `role="radiogroup"` com botões separados por 4px, não um bloco colado.
- Texto técnico nunca vai à tela: `labels.provider` dá o nome do provedor (`manual` vira "Balcão (manual)", id sem rótulo
  vira "Provedor de pagamento"); o tipo do aviso do provedor vira rótulo ("Pagamento atualizado", desconhecido vira "Aviso do
  provedor"); o motivo do aviso é montado de `lastErrorCode` (`AMOUNT_MISMATCH` com `expectedAmountCents` e
  `receivedAmountCents`, `CHARGE_NOT_FOUND`), e o `lastError` do servidor não é exibido.
- Contraste: AA com a paleta padrão da prévia (`preview/preview.css`, medido em teste nos três temas). Texto de pílula, de
  aviso e de legenda é derivado dos tokens (`color-mix` com `--apy-text`), então o host fornece só as cores base, mas elas
  precisam manter **pelo menos 4,5:1 para texto depois da mistura de 75%** (cor do status sobre o fundo de 12% da pílula) e
  **3:1 para a borda da caixa de seleção** (`--apy-muted` sobre `--apy-surface`). Token que não cumpre quebra o AA.
- Pílula para todo valor categórico, tooltip por teclado (`aria-describedby` no próprio botão), foco visível, `role="alert"` nos erros.
- Confirmação (`ConfirmDialog`): foco no "Manter", Tab circula só dentro do diálogo, Esc fecha e o foco volta ao botão que abriu.
- Ação em massa roda no máximo 5 por vez (`BULK_CONCURRENCY`).

## Camada headless

`useChargeList`, `useWebhookEventList`, `useBulkRun`, `useCountdown`, `useCopyToClipboard`, `useAsyncResource`, e as
regras puras `validateRefundAmount`, `remainingRefundableCents`, `canProposeRefund`, `buildTimeline`, `formatCents`.

## Prévia local

`pnpm --filter @adatechnology/payments-ui preview` abre as variações das telas com a API de mentira
(`src/fixtures/fakePaymentsApi.ts`).
