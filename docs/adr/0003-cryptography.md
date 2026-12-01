# ADR 0003 — Criptografia num pacote só, Ed25519 agora e ML-DSA até 2030

Status: ✅ Aceito · 2026-11-30 (decisões D1 a D3) · emenda ML-DSA em 2026-12-01

## Contexto

Os produtos assinavam token de três jeitos: RS256 do Keycloak (transportada e ativada), HS256 com
segredo único e sem `kid` (api-ada, comandada, reservada, financing-chatbot) e um verificador à mão
no `auth-keycloak` que lia o algoritmo do próprio token. Segredos em repouso eram cópias do
`secret-envelope`, e senhas não tinham rehash quando o parâmetro subia.

O RSA-2048 não está quebrado. O risco é o computador quântico: o NIST IR 8547 marca RSA-2048 **e as
curvas elípticas, Ed25519 incluído**, como obsoletos em 2030 e proibidos em 2035, em favor do ML-DSA
(FIPS 204). Trocar de algoritmo duas vezes em cinco anos só é viável se a troca for configuração.

## Decisão

1. **`@adatechnology/cryptography` concentra tokens, segredos e senhas.** Algoritmo vem da
   configuração, numa lista fechada: nunca do cabeçalho do token. Toda saída carrega `kid` (token)
   ou `keyId` (envelope). Uma chave ativa emite; várias validam. Erros tipados, sem chave nem token.
   Infraestrutura fora do ar é `unavailable` (503), nunca inválido.
2. **Ed25519 (EdDSA) para toda assinatura de token, agora.** É a melhor escolha clássica: chave de
   32 bytes, assinatura de 64, determinística, sem padding. Não é defesa contra o quântico.
3. **D1:** evoluir os pacotes existentes (`keycloak-jwt` ganha EdDSA e chaves locais) em vez de
   reescrever. **D2:** tokens próprios saem de HS256 para EdDSA, com validação em cada passo e
   convivência até o token antigo vencer. **D3:** `auth-keycloak` e `nestjs-auth-keycloak` ficam
   descontinuados.
4. **ML-DSA até 2030.** O pacote já emite e valida ML-DSA-44/65/87 (RFC 9964, `cryptography` 0.3.0)
   com chave local por `kid`. A troca Ed25519 → ML-DSA é uma rotação de chave, sem código novo na app.

## Emenda 2026-12-01 — piloto ML-DSA

- O financing-chatbot assina com ML-DSA-65 em staging desde 01/12 (login, refresh, SSE e bot
  validados). Produção segue em HS256 até a troca de chave, que roda por último em todos os
  projetos: EdDSA primeiro, ML-DSA depois de alguns dias estável em staging.
- **O Keycloak não tem ML-DSA** até a 26.8.0 (issues #43690 e #48824; o PR #50358 pede JDK 24+). Os
  tokens do Keycloak ficam em EdDSA até lá; o ML-DSA vale só para os tokens que nós emitimos.
- **Custos medidos:** o token ML-DSA-65 tem ~4,6 KB (contra ~0,3 KB do EdDSA). Servidor com limite
  de cabeçalho de 4 KB (uWebSockets.js, padrão) recusa com 400 antes da rota: subir o limite
  (`UWS_HTTP_MAX_HEADERS_SIZE`) e nunca pôr o token em cookie. O runtime precisa de ML-DSA no
  `node:crypto`: Node 24.7+ ou Bun 1.4+; Node 22 e Bun 1.3 recusam a configuração e não sobem.

## Fora do escopo

Algoritmo ditado por protocolo externo: XMLDSig da SEFAZ (`fiscal-provider`), TLS. No DKIM o
`conversation-module` aceita `ed25519-sha256` e `rsa-sha256` e recusa `rsa-sha1` e chave RSA abaixo
de 1024 bits (RFC 8301).

## O que NÃO fazer

- Ler o `alg` do token para decidir como validar.
- Aceitar `kid` desconhecido tentando as outras chaves.
- Ligar ML-DSA num projeto sem conferir o limite de cabeçalho do servidor e o runtime.
- Remover HS256 ou RS256 antes de o último token emitido com eles vencer.

## Referências

- Spec e tarefas: `specs-cryptography/spec.md` e `tasks.md` (arquivos do projeto).
- NIST IR 8547; FIPS 204; RFC 8037 (EdDSA em JOSE); RFC 9964 (ML-DSA em JOSE); RFC 8301 e 8463 (DKIM).
