---
'@adatechnology/cryptography': minor
---

Segredos guardados: `createSecrets` (e `createCryptography({ secrets })`) sela e abre no envelope do `secret-envelope` e lê, só leitura, os formatos antigos `infra-secret-v1` (infra-module) e `scrypt-aes-gcm` (SecretCipher do comandada) para a migração regravar.
