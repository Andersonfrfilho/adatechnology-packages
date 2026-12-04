# @adatechnology/channel-sync-module

Sincronização com channel manager independente do fornecedor (Beds24 hoje, Channex depois), sobre o `ChannelSyncPort`
de `@adatechnology/scheduling-contracts`.

O produto continua dono da regra de negócio: ele diz quais estadias vende e por quanto (`ArrivalStay`, uma por dia de
entrada, com o total que o site cobraria). O módulo transforma isso no que um portal entende.

```ts
import { buildChannelInventory } from '@adatechnology/channel-sync-module'

const plan = buildChannelInventory({
  fromDate: '2027-01-01',
  untilDate: '2027-04-01',
  stays, // entradas até 30 dias antes e depois da janela, para acertar as pontas
  unitCount: 1,
  occupiedUnits, // Map<'YYYY-MM-DD', unidades tomadas>
  closedDates, // Set de dias fechados
  noDepartureDates, // Set de dias sem saída (folga da equipe)
})
await channel.pushInventory({ updates: [{ externalRoomId, days: plan.days }] })
// plan.priceMismatches: entradas cujo total no portal difere do preço do produto (mostre antes de ligar)
```

Regras:

- **Diária** = total da menor estadia que cobre a noite ÷ noites (o pacote de fim de semana vence o longo do meio da semana).
- **Estadia mínima** = noites da estadia daquela entrada; **máxima** igual quando a saída é fixa.
- **Sem entrada** = dia sem estadia; **sem saída** = dia em que nenhuma estadia fixa termina e nenhuma flexível já poderia
  ter terminado, ou folga de saída.
- **Divergência**: toda entrada cuja soma das diárias se afasta do preço do produto em mais de 1 centavo por noite.

## Reservas do portal e janela de envio

```ts
import { nextPushWindow, planBookingSync } from '@adatechnology/channel-sync-module'

const actions = planBookingSync({
  external: await channel.listBookingsModifiedSince({ since }), // ou a reserva do webhook
  known, // { externalBookingId, status: 'active' | 'cancelled', checkIn, checkOut, externalRoomId }[] do produto
})
// create | update | cancel | ignore (reason: unchanged, pending, blocked, unknown_cancelled, already_cancelled, cancelled_locally)

const { bucket, runAt } = nextPushWindow({ now: new Date() }) // chave `channel_push:<empresa>:<bucket>`, roda 1 janela depois
```

- Pura e idempotente: aplicar as ações e rodar de novo com o estado novo só devolve `ignore`.
- Reserva repetida na mesma rodada (webhook e reconciliação): vale a de `modifiedAt` mais recente.
- Bloqueio do channel manager e pedido ainda pendente nunca criam reserva: voltam como `ignore` com o motivo.
- Reserva que a equipe cancelou no produto não reabre sozinha enquanto o portal a mostra confirmada.

Próximas peças (mesmo pacote): fila de envio coalescida por quarto sobre o `job-queue-module` respeitando a cota do
fornecedor, recebimento do webhook com releitura, reconciliação periódica e a ligação recurso ↔ quarto em schema próprio.
