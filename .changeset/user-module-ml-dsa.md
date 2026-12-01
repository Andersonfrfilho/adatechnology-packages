---
'@adatechnology/user-module': minor
---

Access token próprio em ML-DSA: o algoritmo sai da chave (Ed25519 → EdDSA, ML-DSA-44/65/87 → ML-DSA), então passar de EdDSA para ML-DSA é uma rotação comum. Chave de outro tipo é recusada na configuração. `tokenAlgorithmOfKey` exportado.
