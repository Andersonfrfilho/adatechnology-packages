# @adatechnology/holidays

Feriados nacionais brasileiros e dias úteis, em funções puras. Isomórfico (Node, Bun, navegador), **sem dependências**.
Substitui a tabela de feriados e o cálculo da Páscoa copiados em cada app.

## Instalação

```bash
bun add @adatechnology/holidays
```

## Datas: por que `'YYYY-MM-DD'`

Todas as funções usam a **data local** como string (`LocalDate`). Um `Date` é um instante: `2026-03-11T02:30:00Z` é dia 11 em
UTC e dia 10 em São Paulo, e esse tipo de erro vira "reserva no dia errado". A string não tem fuso, então não há o que errar.
Para converter um instante, informe o fuso:

```ts
import { toLocalDate } from '@adatechnology/holidays'

toLocalDate({ instant: new Date(), timeZone: 'America/Sao_Paulo' }) // '2026-03-10'
```

## Início rápido

```ts
import { createHolidayCalendar } from '@adatechnology/holidays'

const calendar = createHolidayCalendar({
  // estadual, municipal ou da empresa: o host injeta
  extraHolidays: [{ date: '2026-07-09', name: 'Revolução Constitucionalista', kind: 'state' }],
  includeOptional: false, // Carnaval e Corpus Christi (pontos facultativos) só contam se true
})
```

**"Saldo vence 7 dias úteis antes da entrada"**

```ts
const dueDate = calendar.addBusinessDays({ date: checkInDate, days: -7 })
```

**"Preço de feriado"**

```ts
const stayDates = ['2026-04-20', '2026-04-21']
const hasHoliday = stayDates.some((date) => calendar.isHoliday({ date }))
```

**"Sugerir feriado prolongado"**

```ts
calendar.bridgeDays({ year: 2026 })
// [{ holiday: Tiradentes (terça 21/04), bridgeDate: '2026-04-20', start: '2026-04-18', end: '2026-04-21', totalDays: 4 }, ...]
```

## API

| Função | O que faz |
|---|---|
| `listNationalHolidays({ year })` | Nacionais do ano mais os facultativos (`kind: 'optional'`), ordenados. Nome em pt-BR |
| `createHolidayCalendar({ extraHolidays?, includeOptional? })` | Calendário com as funções abaixo |
| `isHoliday({ date })`, `holidayOn({ date })` | É feriado? Qual? |
| `holidaysBetween({ from, to })` | Feriados no intervalo (inclusive), atravessa anos |
| `isBusinessDay({ date })` | Segunda a sexta e não feriado |
| `addBusinessDays({ date, days })` | `days` negativo = antes. `0` devolve a própria data |
| `businessDaysBetween({ from, to })` | Dias úteis em `(from, to]`; negativo se `to < from`. Inversa de `addBusinessDays` |
| `bridgeDays({ year })` | Emendas: feriado de terça sugere a segunda; de quinta, a sexta |
| `easterSunday({ year })` | Domingo de Páscoa (Meeus/Jones/Butcher) |
| `toLocalDate({ instant, timeZone })`, `localDateToWeekday({ date })`, `addDaysToLocalDate({ date, days })` | Utilitários de data local (`0` = domingo) |

`Holiday = { date, name, kind: 'national' | 'optional' | 'state' | 'municipal' | 'custom' }`.

## Feriados incluídos

Confraternização Universal (01/01), Sexta-feira Santa, Tiradentes (21/04), Dia do Trabalho (01/05), Independência (07/09),
Nossa Senhora Aparecida (12/10), Finados (02/11), Proclamação da República (15/11), Consciência Negra (20/11, nacional desde
2024) e Natal. Facultativos: Carnaval (segunda e terça), Quarta-feira de Cinzas e Corpus Christi.

Não há tabela por UF nem por município: o dado muda por empresa e por decreto, então o host injeta em `extraHolidays`.
Um feriado só entra no ano da sua data; para feriado anual, gere a lista do ano (`years.flatMap(...)`).

## Erros

Data fora do formato ou inexistente (`'2026-02-30'`) lança `InvalidLocalDateError` (`code: 'HOLIDAYS_INVALID_LOCAL_DATE'`).
