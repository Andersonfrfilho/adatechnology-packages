---
"@adatechnology/conversation-module": minor
---

DKIM com política de algoritmo (RFC 8301 e RFC 8463): `ed25519-sha256` e `rsa-sha256` valem; assinatura `rsa-sha1` nunca vira `aligned`, mesmo com `pass`, e chave RSA abaixo de 1024 bits é recusada na leitura do DNS (`DKIM_MIN_RSA_KEY_BITS`). `DkimSignatureVerification` ganha `algo`.
