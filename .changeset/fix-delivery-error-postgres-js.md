---
'@adatechnology/meta-whatsapp-module': patch
---

Corrige `MessageRepository.updateMessageStatus` com o driver `postgres` (postgres.js): gravar o motivo da recusa (`deliveryError`) passava um objeto como parâmetro de `sql` e estourava com `ERR_INVALID_ARG_TYPE`. Agora o JSON é serializado e convertido por `::text::jsonb`, o que funciona em `bun-sql` e em postgres.js.
