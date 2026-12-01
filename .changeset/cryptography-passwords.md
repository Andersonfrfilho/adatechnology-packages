---
'@adatechnology/cryptography': minor
---

Senhas: `createPasswords` (e `createCryptography({ passwords })`) com argon2id pelo `Bun.password` e `verify` que devolve `{ valid, needsRehash }`; bcrypt e argon2 mais fraco pedem rehash, hash mais forte nunca é rebaixado e hash corrompido é `valid: false`.
