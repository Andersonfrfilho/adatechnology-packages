---
'@adatechnology/keycloak-jwt': patch
---

Keycloak fora do ar volta a ser `JWKS_UNAVAILABLE`: no Bun 1.3 a conexão recusada chega como `Error` comum (`code: 'ConnectionRefused'`), e não `TypeError`, então era classificada como `TOKEN_INVALID` (401 em vez de 503). Toda falha do `fetch` da JWKS antes da resposta agora é indisponibilidade.
