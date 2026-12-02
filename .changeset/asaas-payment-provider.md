---
'@adatechnology/asaas-payment-provider': minor
---

Novo plugin Asaas (API v3) do trio de pagamentos: Pix (QR + copia-e-cola), boleto, link de cartão com parcelas, cancelamento, estorno total/parcial com chave de idempotência, pré-autorização/captura de cartão por token (`authorized`) e webhook com `asaas-access-token` (fail-closed). Config validada com zod (chave x ambiente, token ≥ 32), idempotência por `externalReference` com conflito explícito, escritas sem resposta viram `PAYMENT_OUTCOME_UNKNOWN`, timeouts e erros sem PII. Usa os novos `CHARGE_STATUS.AUTHORIZED` e `PAYMENT_EVENT_TYPE.PAYMENT_AUTHORIZED` do `payment-contracts` (enums novos: `switch` exaustivo do host precisa tratar os casos).
