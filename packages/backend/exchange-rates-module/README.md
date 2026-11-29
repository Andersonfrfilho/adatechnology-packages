# @adatechnology/exchange-rates-module

Cotações para exibir preços convertidos. Genérico: moeda base e mapa idioma→moeda vêm do host.

- **Provedores:** Banco Central do Brasil PTAX (`CotacaoMoedaPeriodo`, taxa de venda, janela de 7 dias para trás por causa de fim de semana/feriado; só base BRL) com **Frankfurter** (BCE) de reserva (`createDefaultRateProvider`). Respostas validadas com zod. `createFakeRateProvider` para testes (nunca chama a rede).
- **Cache** em Postgres (`exchange_rates.rates`, uma linha por par; migrations próprias em `drizzle.exchange_rates_migrations`: `runExchangeRatesMigrations`).
- **Atualização diária** (`ExchangeRatesRefreshJob`, trava consultiva `pg_try_advisory_xact_lock`): no máximo uma busca por dia por moeda; falhou, serve a última conhecida; mais velha que `staleAfterDays` (3) some do snapshot e o app esconde a conversão.
- **Rota pública** `GET <routePath>` (padrão `/exchange-rates`; Cache-Control 1 h) → `{ data: { base, rates: { USD: { rate, date, source } } } }`. Rate limit por IP é do host.

```ts
const rates = createExchangeRatesModule({ db, base: 'BRL', localeCurrencies: { en: 'USD', es: 'EUR', 'zh-CN': 'CNY' }, routePath: '/public/:slug/exchange-rates' })
await runExchangeRatesMigrations({ db, migrate })
rates.job.start()                  // atualiza ao subir e a cada 24 h
dispatch(rates.routes)             // module-http
```

Testes: `bun test` (Postgres opcional: `EXCHANGE_RATES_TEST_DATABASE_URL`). Gerar migration: `pnpm db:generate` com drizzle-kit 0.x (formato clássico com journal, o que os hosts usam).

