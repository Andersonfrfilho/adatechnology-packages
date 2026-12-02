# CLAUDE.md — @adatechnology/job-queue-contracts

Contratos do par `job-queue-*` (timers duráveis). Sem dependência de runtime; a única função é
`validateScheduleParams` (fronteira do `schedule`, usada pelas duas implementações da porta).

## Invariantes

- `JobStatus` é `const` object, nunca `enum`; o módulo espelha os valores num CHECK do banco.
- `idempotencyKey` obrigatória; job cancelado/concluído com a mesma chave é devolvido, nunca reativado.
- `payload` só com ids e flags (nenhum dado pessoal); `lastError`/logs idem.
- `PermanentJobError` é reconhecido por `isPermanentJobError` (marca na instância), para funcionar com
  duas cópias do pacote (ESM + CJS).
- `ClockPort`/`LoggerPort` têm a mesma forma dos de `notification-contracts` (sem import cruzado).

## Comandos

```bash
pnpm --filter @adatechnology/job-queue-contracts run check
pnpm --filter @adatechnology/job-queue-contracts run test
pnpm --filter @adatechnology/job-queue-contracts run build
```
