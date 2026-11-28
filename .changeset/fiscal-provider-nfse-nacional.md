---
'@adatechnology/fiscal-provider': minor
---

NFS-e Nacional: novo `model: 'nfse-nacional'` (`NfseNacionalProvider`) que emite (`POST /nfse`) e cancela (evento e101101) direto na API Sefin Nacional, sem intermediário. Genérico: certificado A1, prestador, regime e numeração da DPS entram por parâmetro, sem depender de banco ou fila do app. DPS v1.01 com IBS/CBS validada contra o XSD oficial, assinatura RSA-SHA256, mTLS, `homologacao` apontando para a produção restrita. Transporte injetável (`NfseNacionalTransport`) e builders exportados (`buildNfseNacionalDps`, `buildNfseNacionalCancelEvent`).
