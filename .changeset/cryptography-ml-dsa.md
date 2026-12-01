---
"@adatechnology/cryptography": minor
---

ML-DSA-44/65/87 (FIPS 204, RFC 9964) nos tokens próprios, por `kid` ao lado do EdDSA, só com chave local. Precisa de Bun 1.4+ ou Node 24.7+; no Bun 1.3 recusa com erro de configuração. Novo `isTokenAlgorithmAvailable`.
