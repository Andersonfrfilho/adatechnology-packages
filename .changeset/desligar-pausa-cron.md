---
"@adatechnology/infra-contracts": patch
"@adatechnology/infra-module": patch
---

Desligar um ambiente agora pausa a agenda cron dos serviços que têm uma (`getCronSchedule`/`setCronSchedule` no gateway, `CronScheduleStore`, `INFRA_CRON_PAUSED_SCHEDULE`) e ligar devolve a agenda original. Antes, parar o deployment de um serviço cron do Railway não impedia o próximo disparo, que criava um deployment novo e religava o serviço sozinho.
