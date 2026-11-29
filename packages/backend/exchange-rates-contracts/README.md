# @adatechnology/exchange-rates-contracts

Tipos, schemas zod e funções puras para mostrar um preço também na moeda do visitante, sem cobrar nela.

- `ExchangeRate` = `{ rate, date, source }`; `rate` é quantas unidades da moeda **base** compram 1 unidade da moeda do visitante (base BRL, USD: `5.32`).
- `ExchangeRateProviderPort` — uma fonte de cotação (`fetchRate({ base, currency, now })`; `undefined` = não tem o par).
- `LocaleCurrencyMap` + `currencyForLocale` / `currenciesOf` — idioma → moeda configurável por produto (o idioma da base não ganha moeda extra).
- `buildApproximateAmount({ amountCents, base, currency, locale, rate })` — `≈ $395` (unidades inteiras, `Intl`) e os dados do tooltip (`oneUnit`, `rateInBase`, `date`, `source`). A frase do tooltip é do app (ele é dono dos idiomas).
- `isRateStale`, `convertFromBase`, `exchangeRatesSnapshotSchema`, `exchangeRatesResponseSchema` (`{ data: { base, rates } }`).

```ts
const map = { en: 'USD', es: 'EUR', 'zh-CN': 'CNY' }
const currency = currencyForLocale({ map, locale: 'en', base: 'BRL' })
const approx = currency && rates.USD && buildApproximateAmount({ amountCents: 210000, base: 'BRL', currency, locale: 'en', rate: rates[currency] })
// approx.text → "≈ $395"
```
