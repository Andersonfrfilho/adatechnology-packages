# Tasks — `@adatechnology/cryptography` e migrações

Referência: `.specs/features/cryptography/spec.md`. Relatório de origem: "Migração do RSA nos projetos".

> ✅ **D1, D2 e D3 fechadas em 2026-11-30.** Ed25519 para todo token; evoluir `keycloak-jwt`;
> tokens próprios saem de HS256; `auth-keycloak` e `nestjs-auth-keycloak` deprecated.

Regra de toda fase de migração: **não avança para o próximo item sem a validação do item anterior
marcada.** Cada deploy é seguido de checagem em staging e depois em produção.

## Fase 0 — Decisão
- [x] **T0.1** Algoritmo: Ed25519 (EdDSA). Motivo registrado na seção 0 da spec.
- [x] **T0.2** D1 evoluir pacotes, D2 tokens próprios para EdDSA, D3 deprecar `auth-keycloak`.
- [ ] **T0.3** Registrar como ADR em `docs/adr/0003-cryptography.md`, com a meta de ML-DSA até 2030.

## Fase 1 — Pacote (adatechnology-packages)
- [x] **T1.1a** `EdDSA` em `KEYCLOAK_JWT_ALGORITHMS` do `keycloak-jwt`, com contrato da convivência
      RS256 + EdDSA (`test/eddsa-migration.contract.test.ts`). Destrava a Fase 2.
- [ ] **T1.1b** `keycloak-jwt` → `@adatechnology/cryptography`: chaves locais por `kid` além da JWKS remota.
      **Aceite:** token Ed25519 validado via chave local.
- [ ] **T1.2** `tokens.sign` com chave ativa (`EdDSA` e `HS256`) e `kid` no cabeçalho.
- [ ] **T1.3** `secrets` reexportando o `secret-envelope` + adaptador `legacy` só de leitura para o
      formato do `infraSecretCipher` (api-ada) e do `SecretCipher` (comandada).
- [ ] **T1.4** `passwords` sobre argon2id com `needsRehash`.
- [ ] **T1.5** Testes de contrato da spec (seção 6): `alg` fora da lista, `alg: none`, `kid`
      desconhecido, JWKS fora do ar = `unavailable`, RS256 + EdDSA juntos, erros sem segredo.
- [ ] **T1.6** `keycloak-jwt` vira reexport deprecated; `auth-keycloak` e `nestjs-auth-keycloak`
      marcados deprecated no npm e no README.
- [ ] **T1.7** `user-module` troca `auth-keycloak` por `tokens.verify` (`UserModule.ts:95`).
- [ ] **T1.8** Changeset e publicação.

## Fase 2 — Keycloak RS256 → EdDSA (transportada e ativada)
- [ ] **T2.1** transportada: `algorithms: ['RS256', 'EdDSA']` em `keycloak-jwt.gateway.ts:57`, subir dependência.
- [ ] **T2.2** ativada: `ACCEPTED_ALGORITHMS = ['RS256', 'EdDSA']`, emenda no ADR 0001, fixture Ed25519.
- [ ] **T2.3** Deploy das duas APIs. **Validar:** login e chamadas autenticadas seguem com RS256.
- [ ] **T2.4** Keycloak staging: provedor `eddsa-generated` (Ed25519) com prioridade maior;
      "Default signature algorithm" = EdDSA; limpar algoritmo fixo nos clients
      (`transportada-api`, `ativada-session`, service account do worker).
- [ ] **T2.5** **Validar em staging:** token novo tem `alg: EdDSA`; login, refresh, worker com
      service account; sem pico de `ERR_JOSE_ALG_NOT_ALLOWED` / `ERR_JWKS_NO_MATCHING_KEY`.
- [ ] **T2.6** Repetir T2.4 e T2.5 em produção.
- [ ] **T2.7** `rsa-generated` passivo por 24 h; depois desabilitar e remover.
- [ ] **T2.8** APIs com `['EdDSA']` só. Deploy. **Validar** de novo o roteiro de T2.5.

## Fase 3 — Tokens próprios HS256 → EdDSA
Para cada app, os passos da seção 5.1 da spec. Marcar cada linha só depois da validação.

| app | chave no Railway | validar só (HS256+EdDSA) | emitir EdDSA | convivência | remover HS256 |
| --- | --- | --- | --- | --- | --- |
| api-ada (painel + `user-module`) | [ ] | [ ] | [ ] | [ ] 15 min | [ ] |
| comandada | [ ] | [ ] | [ ] | [ ] TTL do access | [ ] |
| reservada | [ ] | [ ] | [ ] | [ ] TTL do access | [ ] |
| financing-chatbot | [ ] | [ ] | [ ] | [ ] **7 dias** (refresh JWT) | [ ] |

- [ ] **T3.1** api-ada: `accessToken.ts:20` e `PANEL_JWT_SECRET` → `TOKEN_SIGNING_PRIVATE_KEY`/`TOKEN_SIGNING_KEY_ID`.
- [ ] **T3.2** comandada: `LoginUseCase.ts:91`, `RefreshTokenUseCase.ts`, `authenticate.ts`, `WebSocketHub.ts`.
- [ ] **T3.3** reservada: `staff/shared/tokens.ts:28,38`.
- [ ] **T3.4** financing-chatbot: `Login.use-case.ts:67`, `IssueSseTicket.use-case.ts:25`,
      `authenticate.ts:68`, `server.ts:99`; corrigir `.specs` que dizem RS256.
- [ ] **T3.5** **Validar em cada app (staging, depois produção):** login, refresh, SSE/WebSocket com
      ticket, logout; token HS256 anterior aceito até expirar; métrica de recusas sem pico.

## Fase 4 — Segredos em repouso
- [ ] **T4.1** api-ada: `infraSecretCipher.ts` → `secrets`; leitura do formato antigo pelo `legacy`.
- [ ] **T4.2** comandada: `SecretCipher.ts` → `secrets`; chave própria em vez de derivar do `APP_SECRET`.
- [ ] **T4.3** Recifrar na próxima escrita ou por job. **Validar:** nenhum registro no formato antigo.
- [ ] **T4.4** Remover o adaptador `legacy`.

## Fase 5 — Senhas
- [ ] **T5.1** Rehash no login (`needsRehash`) em api-ada, comandada e reservada.

## Fase 6 — Fora do pacote
- [ ] **T6.1** financing-chatbot `infra/postgres/generate-certificates.sh:28,32`: `rsa:2048` → ECDSA P-256.
- [ ] **T6.2** `conversation-module` DKIM: aceitar `ed25519-sha256`; recusar `rsa-sha1` e chaves < 1024 bits.
- [ ] **T6.3** Conferir algoritmo da keystore Android da comandada (`~/.comandada-keystore`); manter se RSA ≥ 2048.
- [ ] **T6.4** Acompanhar notas técnicas da SEFAZ sobre SHA-256 no XMLDSig (`fiscal-provider`).
