---
'@adatechnology/asaas-payment-provider': minor
---

Novo plugin Asaas (API v3) do trio de pagamentos: Pix (QR + copia-e-cola), boleto, link de cartão com parcelas, cancelamento, estorno total/parcial, pré-autorização/captura de cartão por token e webhook com `asaas-access-token` (fail-closed). Config validada com zod (chave x ambiente), idempotência por `externalReference`, erros temporários/permanentes tipados e sem PII.
