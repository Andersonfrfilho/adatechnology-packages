# CLAUDE.md — @adatechnology/holidays

Feriados nacionais brasileiros e aritmética de dias úteis. Isomórfico, sem dependência de runtime, só funções puras.

## Invariantes

- Data é sempre `LocalDate` (`'YYYY-MM-DD'`): string não carrega instante, então nenhum fuso desloca o dia. Para sair de um
  `Date`, use `toLocalDate({ instant, timeZone })` (Intl), nunca `toISOString().slice(0, 10)` (é UTC).
- Aritmética interna em UTC puro (`Date.UTC`), sem horário de verão; data inexistente (`2026-02-30`) lança `InvalidLocalDateError`.
- Toda função recebe um objeto e tem retorno tipado explícito.
- `kind: 'optional'` (Carnaval, Quarta de Cinzas, Corpus Christi) só conta como feriado com `includeOptional: true`.
- Estadual/municipal/da empresa vem do host em `extraHolidays`; não existe tabela por UF aqui (decisão: dado de empresa é dado, não código).
- 20/11 só é nacional a partir de 2024. Finados (02/11) é nacional.
- `addBusinessDays` e `businessDaysBetween` são inversas: o intervalo é `(from, to]`.
- `bridgeDays`: feriado de terça sugere a segunda, de quinta sugere a sexta; ponte que já é feriado é descartada.

## Comandos

```bash
pnpm --filter @adatechnology/holidays run check
pnpm --filter @adatechnology/holidays run test
pnpm --filter @adatechnology/holidays run build
```
