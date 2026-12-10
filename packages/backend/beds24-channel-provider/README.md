# @adatechnology/beds24-channel-provider

Channel manager pela [API V2 da Beds24](https://beds24.com/api/v2), atrás do `ChannelSyncPort` de
`@adatechnology/scheduling-contracts`. O app é a agenda-mestra: empurra disponibilidade, diária e restrições
por dia, e recebe as reservas do Booking.com, Airbnb, Expedia e Despegar/Decolar.

```ts
import { createBeds24ChannelProvider } from '@adatechnology/beds24-channel-provider'

const channel = createBeds24ChannelProvider({
  // Parceiro do Marketplace: um token da organização para todo cliente que ativou a integração.
  credentials: { kind: 'organization', organization: env.BEDS24_ORGANIZATION, accessToken: env.BEDS24_ACCESS_TOKEN },
  // Ou, por conta (convite gerado pelo cliente): { kind: 'refreshToken', refreshToken }
  propertyId: company.beds24PropertyId,
  priceSlot: 1, // qual dos 16 preços diários recebe a diária
  webhookSecret: env.BEDS24_WEBHOOK_SECRET, // >= 32 caracteres; vazio recusa todo webhook
})

await channel.pushInventory({
  updates: [{ externalRoomId: '123456', days: [{ date: '2027-01-06', available: 1, priceCents: 225000, minStay: 2 }] }],
})
```

## O que a porta faz

| Método | Para quê |
|---|---|
| `listRooms()` | quartos da propriedade, para o painel ligar unidade ↔ quarto |
| `pushInventory({ updates })` | grava livres, fechado, sem entrada/sem saída, diária e estadia mín./máx. Junta dias iguais em faixas. Devolve aceitos, recusados e a cota que sobrou |
| `getBooking({ externalBookingId })` | uma reserva, relida da API |
| `listBookingsModifiedSince({ since })` | reconciliação: novas, alteradas, canceladas e bloqueios |
| `handleBookingWebhook(request)` | confere o segredo e relê a reserva; devolve `booking` ou `ignored` |

Do hóspede só se lê nome, e-mail e telefone (celular primeiro), em `booking.guest`, e só quando a chave da
Beds24 tem a permissão `bookings-personal:read`; sem ela `guest` fica ausente. O e-mail pode ser de repasse do
portal (ex.: `@guest.booking.com`). É dado pessoal: o provider não loga, e quem consome não deve logar.

## Webhook

A Beds24 não assina o webhook de reserva. Configure em *Settings > Properties > Access > Booking Webhook*, versão
"2, sem dados pessoais", com a URL `https://api.<zona>/…/beds24?secret=<segredo>`, ou mande o segredo no
cabeçalho `x-beds24-webhook-secret`. O provider compara em tempo constante e **busca a reserva na API**: o corpo
só serve para achar o id. Webhook repetido ou forjado com segredo vazado no máximo faz reler uma reserva existente.
Como o webhook pode atrasar ou se perder, rode também a reconciliação (`listBookingsModifiedSince`) a cada poucos minutos.

## Erros e cota

Todo erro é `ChannelSyncError` com `isTemporary`:

- credencial recusada (`CHANNEL_SYNC_UNAUTHORIZED`): permanente, avise a equipe;
- cota esgotada (`ChannelSyncRateLimitedError`, `retryAfterSeconds`): a conta tem 100 créditos a cada 5 min
  (200 por € 10/mês). O worker do host coalesce as mudanças por quarto e espera a janela;
- Beds24 fora do ar (`CHANNEL_SYNC_TEMPORARY`): repita com backoff. Gravar o calendário é idempotente
  (valores absolutos), então repetir é seguro;
- dado recusado (`CHANNEL_SYNC_REJECTED`): permanente (data inválida, quarto que não existe).

## Limites da Beds24 (conferidos na documentação em dez/2026)

- Não há sandbox: teste numa conta de verdade com um anúncio de teste.
- Regra de preço não se cria pela API (só se edita). A diária precisa de um preço diário já configurado na conta;
  sem preço, o calendário não volta nada e o portal não recebe disponibilidade.
- Webhook de reserva chega em média com 1 min de atraso.
- Despegar/Decolar: exporta disponibilidade, preço e estadia mín./máx. e importa reservas, alterações e cancelamentos,
  mas a importação leva ~15 min e o portal não aceita "fechado para entrada/saída". Regra de dia de entrada precisa
  de outro desenho nesse canal (ex.: estadia mínima por dia de chegada).
- Token de refresh parado por 30 dias expira; token de acesso dura 24 h e é renovado sozinho.
