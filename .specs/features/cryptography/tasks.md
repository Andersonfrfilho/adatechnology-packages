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
- [x] **T1.1a** (#71, `keycloak-jwt` 0.2.0 publicado) `EdDSA` em `KEYCLOAK_JWT_ALGORITHMS` do `keycloak-jwt`, com contrato da convivência
      RS256 + EdDSA (`test/eddsa-migration.contract.test.ts`). Destrava a Fase 2.
- [x] **T1.1b** `keycloak-jwt` → `@adatechnology/cryptography`: chaves locais por `kid` além da JWKS remota.
      **Aceite:** token Ed25519 validado via chave local.
- [x] **T1.2** `tokens.sign` com chave ativa (`EdDSA` e `HS256`) e `kid` no cabeçalho.
      Feito em `@adatechnology/cryptography@0.1.0` (PR adatechnology-packages#73, publicado em 01/12/2026, 24 contratos).
- [x] **T1.3** (PR adatechnology-packages#74 mergeado, `cryptography` 0.2.0) `secrets` reexportando o `secret-envelope` + adaptador `legacy` só de leitura para o
      formato do `infraSecretCipher` (api-ada) e do `SecretCipher` (comandada).
- [x] **T1.4** (PR adatechnology-packages#75, `cryptography` 0.2.0: os dois changesets minor saíram juntos) `passwords` sobre argon2id com `needsRehash`.
- [x] **T1.5** (#73, `test/tokens.contract.test.ts`) Testes de contrato da spec (seção 6): `alg` fora da lista, `alg: none`, `kid`
      desconhecido, JWKS fora do ar = `unavailable`, RS256 + EdDSA juntos, erros sem segredo.
- [x] **T1.6** (PR adatechnology-packages#76) `auth-keycloak` e
      `nestjs-auth-keycloak` descontinuados no README e no npm (`npm deprecate` no `publish.yml`).
      **Mudança de plano:** o `keycloak-jwt` NÃO vira reexport. O `cryptography` depende dele para a JWKS
      remota, então reexportar criaria ciclo, e marcá-lo deprecated avisaria quem instala o `cryptography`.
      Ele segue como peça interna.
- [x] **T1.7** `user-module` verifica o token do Keycloak pelo `createTokenVerifier` do `cryptography`
      (`src/shared/keycloakTokenVerifier.ts`, 8 testes com Keycloak falso RS256 + EdDSA): `iss` e `aud`
      obrigatórios, `RS256`+`EdDSA` por padrão, fora do ar = `ProviderDisabledError` (503).
- [x] **T1.8** Changeset e publicação a cada PR (`cryptography` 0.1.0 e 0.2.0; `user-module` 0.8.0; `keycloak-jwt` 0.2.1).

## Fase 2 — Keycloak RS256 → EdDSA (transportada e ativada)
- [x] **T2.1** (transportada#1013 staging, #1017 main) transportada: `algorithms: ['RS256', 'EdDSA']` em `keycloak-jwt.gateway.ts:57`, subir dependência.
- [x] **T2.2** (ativada#5, mergeado) ativada: `ACCEPTED_ALGORITHMS = ['RS256', 'EdDSA']`, emenda no ADR 0001, fixture Ed25519.
- [x] **T2.3** (transportada staging e produção; ativada mergeada) Deploy das duas APIs. **Validar:** login e chamadas autenticadas seguem com RS256.
- [x] **T2.4** (transportada#1016: reconcile cria `eddsa-generated` e troca o padrão por `realm/signature-algorithm.json`; validado num Keycloak 26.5.2 real) Keycloak staging: provedor `eddsa-generated` (Ed25519) com prioridade maior;
      "Default signature algorithm" = EdDSA; limpar algoritmo fixo nos clients
      (`transportada-api`, `ativada-session`, service account do worker).
- [x] **T2.5** (deploy 46558550840: JWKS com Ed25519 conferido no ar; 401 do worker em staging é anterior à troca) **Validar em staging:** token novo tem `alg: EdDSA`; login, refresh, worker com
      service account; sem pico de `ERR_JOSE_ALG_NOT_ALLOWED` / `ERR_JWKS_NO_MATCHING_KEY`.
- [x] **T2.6** (transportada#1020, 01/12 04:43 UTC; worker 200 com token EdDSA, zero 4xx/5xx na hora seguinte) Repetir T2.4 e T2.5 em produção. Pendente: Keycloak da ativada (sem deploy versionado neste repositório).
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
