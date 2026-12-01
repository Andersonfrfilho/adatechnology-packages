---
'@adatechnology/user-module': minor
'@adatechnology/user-contracts': minor
---

Access token em EdDSA: `accessToken.signingKey` (Ed25519 com `kid`, pelo `@adatechnology/cryptography`) e `accessToken.verificationKeys` permitem migrar do HS256 em passos (aceitar EdDSA → emitir EdDSA → recusar HS256) sem derrubar sessão. `accessToken.secret` fica opcional quando há `signingKey`. Sem as chaves novas o token continua o HS256 de sempre, byte a byte. Exporta `publicKeyFromPrivateKey`.
