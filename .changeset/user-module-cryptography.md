---
'@adatechnology/user-module': minor
'@adatechnology/user-contracts': minor
'@adatechnology/customer-module': patch
---

O login Keycloak do `user-module` passa a verificar o token pelo `@adatechnology/cryptography` no lugar do `@adatechnology/auth-keycloak` (descontinuado): `iss` e `aud` obrigatórios, lista fechada de algoritmos (`RS256` e `EdDSA` por padrão, para atravessar a troca da chave do realm) e Keycloak fora do ar como `503`. `KeycloakConfig` ganha `audience` (padrão `clientId`) e `algorithms`. O `customer-module` deixa de declarar o `auth-keycloak`, que não usava.
