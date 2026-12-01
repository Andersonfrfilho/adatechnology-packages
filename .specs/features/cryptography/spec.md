# Spec — `@adatechnology/cryptography`

Um pacote só para tudo que os produtos fazem com chave: assinar e validar tokens, cifrar segredos em
repouso e guardar senhas. O objetivo não é trocar algoritmo hoje; é fazer a **próxima** troca virar
configuração, sem mexer no código das apps e sem derrubar sessão nem perder dado cifrado.

Decisão de algoritmo (2026-11-30): **Ed25519 (EdDSA)** para toda assinatura de token, no lugar do
RS256 (Keycloak) e do HS256 (tokens próprios). AES-256-GCM e argon2id ficam.

## 0. Por que trocar

- **O RSA não está quebrado.** Fatorar RSA-2048 com computador clássico segue fora de alcance, e as
  notícias de "RSA quebrado" falam de números de poucas dezenas de bits ou de estimativas teóricas.
- **O risco real é o computador quântico.** Estimativas de 2025 baixaram para menos de 1 milhão de
  qubits o necessário para quebrar RSA-2048. O NIST (IR 8547) marca RSA-2048 **e também curvas
  elípticas, Ed25519 incluído** como obsoletos em 2030 e proibidos em 2035, em favor de ML-DSA (FIPS 204).
- **Logo, Ed25519 não é a defesa contra o quântico.** É a melhor escolha clássica de hoje: chave de 32
  bytes, assinatura de 64, mais rápida, determinística e sem armadilhas de padding.
- **A defesa contra o quântico é este pacote.** Com algoritmo vindo da configuração e chaves com `kid`,
  trocar Ed25519 por ML-DSA (ou um híbrido) até 2030 vira mudança de configuração, não de código.

## 1. O que existe hoje, medido

Levantamento de 2026-11-30 em `Documents/personal` (detalhe no relatório "Migração do RSA nos projetos").

| onde | o que faz | algoritmo | problema |
|---|---|---|---|
| transportada `keycloak-jwt.gateway.ts:57` | valida token do Keycloak | RS256 | lista fixa no código |
| ativada `authentication.constant.ts:6` | valida token do Keycloak | RS256 | lista fixa no código e no ADR 0001 |
| `keycloak-jwt` (este repo) | verificador sobre `jose` + JWKS remota | RS/PS/ES | não aceita EdDSA |
| `auth-keycloak` (este repo) `verify.ts` | verificador à mão com `createVerify` | RSA/EC | algoritmo vem do token, `jwks[0]` sem `kid`, sem `aud`, `exp` opcional, ES256 nunca valida, sem OKP |
| api-ada `accessToken.ts:20`, `user-module` `TokenService.ts:12` | emite e valida token do painel | HS256 | nenhum; segredo único sem `kid` |
| financing-chatbot, comandada, reservada | emite e valida token próprio | HS256 | nenhum; segredo único sem `kid` |
| `secret-envelope` (este repo) | segredo em repouso | AES-256-GCM, `keyId`, AAD | nenhum |
| api-ada `infraSecretCipher.ts` | token do Railway em repouso | AES-256-GCM | cópia do `secret-envelope`, uma chave só |
| comandada `SecretCipher.ts` | certificado A1 em repouso | AES-256-GCM | cópia, chave derivada do `APP_SECRET` |
| api-ada `createAgent.use-case.ts:25` e afins | senha | argon2id (`Bun.password`) | sem rehash quando o parâmetro sobe |

Fora do escopo, porque o algoritmo é ditado pelo protocolo externo: XMLDSig `rsa-sha1` da SEFAZ
(`fiscal-provider`), DKIM, TLS.

## 2. Regras que o pacote garante

1. **Lista fechada de algoritmos vinda da configuração.** O algoritmo de um token nunca é lido do
   próprio token para decidir como validar. Algoritmo fora da lista é recusado.
2. **Toda saída carrega quem a produziu.** Token tem `kid` no cabeçalho; envelope tem `version`,
   `algorithm` e `keyId`. Sem isso não existe rotação.
3. **Uma chave ativa, várias de leitura.** Emite e cifra só com a ativa; valida e decifra com
   qualquer chave listada. Chave fora da lista falha fechado, sem tentar as outras.
4. **Erros tipados que nunca carregam chave, token, texto em claro ou AAD.**
5. **Falha de infraestrutura não vira "inválido".** JWKS inalcançável é `unavailable` (o host responde
   503), nunca `rejected` (401) e nunca autenticado.
6. Sem log interno; o host decide o que registrar.

## 3. Forma

```ts
import { createCryptography } from '@adatechnology/cryptography'

const cryptography = createCryptography({
  tokens: {
    // Emissão: só quem emite token configura. Uma chave ativa.
    sign: { algorithm: 'EdDSA', keyId: 'tok-2026-12', privateKey: env.TOKEN_SIGNING_KEY },
    // Validação: lista fechada + de onde vêm as chaves (locais, JWKS remota, ou as duas).
    verify: {
      algorithms: ['RS256', 'EdDSA'],
      issuer: env.TOKEN_ISSUER,
      audience: env.TOKEN_AUDIENCE,
      jwksUrl: env.KEYCLOAK_JWKS_URL,          // opcional
      keys: { 'tok-2026-12': env.TOKEN_PUBLIC_KEY }, // opcional
    },
  },
  secrets: {
    activeKeyId: 'sec-2026-12',
    keys: { 'sec-2026-01': env.SECRET_KEY_PREVIOUS, 'sec-2026-12': env.SECRET_KEY },
  },
  passwords: { algorithm: 'argon2id', memoryCost: 19_456, timeCost: 2 },
})

await cryptography.tokens.sign({ subject, claims, expiresInSeconds })
await cryptography.tokens.verify(token)          // authenticated | rejected(code) | unavailable
await cryptography.secrets.encrypt({ plaintext, additionalAuthenticatedData })
await cryptography.secrets.decrypt({ envelope, additionalAuthenticatedData })
await cryptography.passwords.hash(password)
await cryptography.passwords.verify({ hash, password }) // { valid, needsRehash }
```

A v1 evolui os pacotes existentes (D1): o `keycloak-jwt` ganha emissão, chaves locais e EdDSA e
passa a se chamar `@adatechnology/cryptography` com a capacidade `tokens` (o nome antigo vira reexport
deprecated); o `secret-envelope` continua como está e é reexportado em `secrets`.

Cada capacidade é opcional: quem só valida token do Keycloak passa só `tokens.verify`.

### Algoritmos suportados na v1

| capacidade | ativo recomendado | também aceito |
|---|---|---|
| tokens entre serviços | `EdDSA` (Ed25519) | `RS256`, `ES256` (só para conviver numa migração) |
| tokens da própria API | `EdDSA` (Ed25519) | `HS256` (só para conviver na migração) |
| segredos | `A256GCM` | — |
| senhas | `argon2id` | `bcrypt` só para verificar e pedir rehash |

Pós-quântico: quando `jose` e Keycloak suportarem ML-DSA (FIPS 204), ele entra como mais um valor de
`algorithms`, sem mudar a API.

### Por dentro

- `tokens` é o `keycloak-jwt` evoluído, sobre `jose` (`SignJWT`, `jwtVerify`, `createRemoteJWKSet`).
- `secrets` reaproveita o `secret-envelope` como dependência; não reescreve a cifra.
- `passwords` usa `Bun.password` e compara os parâmetros gravados no hash com os configurados para
  devolver `needsRehash`.

## 4. Rotação (o que a próxima troca vira)

1. Adicionar a chave ou o algoritmo novo em `verify`/`keys` e fazer deploy de quem valida.
2. Tornar a nova a ativa em quem emite ou cifra.
3. Esperar o último token antigo expirar; para segredos, rodar o recifrador (seção 5).
4. Remover a antiga da configuração.

Rollback em qualquer ponto antes do passo 4: voltar a ativa.

## 5. Adoção, em ordem

| ordem | produto | troca | dado existente |
|---|---|---|---|
| 1 | este repo | evoluir o `keycloak-jwt` para `@adatechnology/cryptography` (EdDSA, emissão, chaves locais); `auth-keycloak` fica deprecated e o `user-module` troca para o novo | — |
| 2 | transportada, ativada | `tokens.verify` com `['RS256', 'EdDSA']`; emenda no ADR 0001 da ativada | nenhum |
| 3 | Keycloak (Railway) | provedor `eddsa-generated` ativo, `rsa-generated` passivo por 24 h, depois removido; APIs com `['EdDSA']` | sessões seguem: refresh do Keycloak usa a chave HMAC do realm |
| 4 | api-ada (+ `user-module`), comandada, reservada, financing-chatbot | tokens próprios de HS256 para EdDSA (seção 5.1) | HS256 aceito só durante a convivência |
| 5 | api-ada `infraSecretCipher`, comandada `SecretCipher` | `secrets` | formato antigo lido por um adaptador `legacy` só de leitura; recifrar na próxima escrita ou por job, depois remover o adaptador |
| 6 | todos | `passwords.verify` com rehash no login | hash antigo continua válido |

### 5.1 Tokens próprios de HS256 para EdDSA, com validação

Por app, nesta ordem:

1. Gerar par Ed25519 por app e ambiente (`openssl genpkey -algorithm ed25519`) e criar no Railway
   `TOKEN_SIGNING_PRIVATE_KEY` (PKCS#8 base64) e `TOKEN_SIGNING_KEY_ID`. O `*_JWT_SECRET` atual fica.
2. Deploy só de validação: `verify.algorithms = ['HS256', 'EdDSA']`, emissão ainda HS256.
3. Deploy de emissão: `sign.algorithm = 'EdDSA'`.
4. Convivência pelo maior TTL de token assinado: 15 min no painel da Ada; 9 h de access e **7 dias de
   refresh JWT** no financing-chatbot. Refresh tokens opacos no Redis (api-ada, comandada) não mudam.
5. Remover HS256 de `verify` e apagar o segredo antigo do Railway.

Validação obrigatória antes de cada passo seguinte (feita por quem executa a migração):

- testes de contrato da seção 6 verdes no app;
- em staging: login, refresh, SSE/WebSocket com ticket e logout funcionando com token novo; token HS256
  emitido antes do passo 3 continua aceito até expirar;
- métrica de recusas por motivo (`alg`, `kid`, assinatura) sem pico depois de cada deploy;
- em produção, repetir o roteiro com um usuário de teste antes de seguir.

## 6. Testes de contrato

- token com `alg` fora da lista, `alg: none`, `kid` desconhecido, `kid` ausente com várias chaves: recusado;
- token RS256 e EdDSA aceitos ao mesmo tempo durante a convivência;
- JWKS fora do ar: `unavailable`, nunca `rejected` e nunca autenticado;
- `aud`, `iss`, `exp` obrigatórios;
- envelope cifrado com a chave antiga decifra depois da rotação; com chave removida, falha fechado;
- nenhum erro serializado contém chave, token, texto em claro ou AAD;
- `needsRehash` verdadeiro quando o custo configurado sobe.

## 7. Decisões (2026-11-30)

- **D1 — evoluir os pacotes existentes** em vez de criar outro do zero (ver seção 3).
- **D2 — tokens próprios também vão para EdDSA**, com o roteiro de validação da seção 5.1.
- **D3 — `auth-keycloak` e `nestjs-auth-keycloak` deprecated.** NestJS não é mais usado nos produtos; o
  `user-module` passa a usar `tokens.verify`.
