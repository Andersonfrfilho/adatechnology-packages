# @adatechnology/cryptography

Um lugar só para o que os produtos fazem com chave. Traz **tokens** (emitir e validar JWT com `kid` e
lista fechada de algoritmos) e, desde a 0.2, **segredos** em repouso (o envelope do `secret-envelope` e a
leitura dos formatos antigos) e **senhas** (argon2id com rehash).

## Por que

O RSA não está quebrado. O risco é o computador quântico: o NIST (IR 8547) deprecia RSA e curvas
elípticas, Ed25519 incluído, em 2030, e os proíbe em 2035, em favor de ML-DSA. Ed25519 é a melhor
escolha clássica de hoje: mais rápido, determinístico e sem armadilha de padding. O que protege da
próxima troca é este pacote. Algoritmo e chave vêm da configuração, então trocar Ed25519 por ML-DSA
vira mudança de configuração, não de código.

## Uso

```ts
import { createCryptography } from '@adatechnology/cryptography'

const cryptography = createCryptography({
  tokens: {
    sign: {
      algorithm: 'EdDSA',
      keyId: env.TOKEN_SIGNING_KEY_ID,
      privateKey: env.TOKEN_SIGNING_PRIVATE_KEY, // PKCS#8, PEM ou DER em base64
      issuer: 'https://api.exemplo',
      audience: 'painel',
    },
    verify: {
      algorithms: ['EdDSA'],
      issuer: 'https://api.exemplo',
      audience: 'painel',
      keys: { [env.TOKEN_SIGNING_KEY_ID]: { algorithm: 'EdDSA', publicKey: env.TOKEN_SIGNING_PUBLIC_KEY } },
    },
  },
})

const { token, expiresAt } = await cryptography.tokens.sign({
  subject: user.id,
  claims: { role },
  expiresInSeconds: 900,
})

const result = await cryptography.tokens.verify(token)
if (result.status === 'unavailable') return new Response(null, { status: 503 })
if (result.status === 'rejected') return new Response(null, { status: 401 }) // result.code diz o motivo
result.token.subject
```

Para gerar o par Ed25519: `await generateTokenKeyPair()` (ou `openssl genpkey -algorithm ed25519`).

## Regras

- O `alg` do token nunca decide sozinho. Fora de `algorithms` é `TOKEN_ALGORITHM_REJECTED`, `none` incluído.
- Todo token emitido leva `kid`. Um `kid` desconhecido ou de outro algoritmo é `TOKEN_KEY_REJECTED`, sem tentar outras chaves. Isso fecha a confusão de algoritmo, em que alguém assina HS256 usando a chave pública como segredo.
- `exp` e `sub` são sempre obrigatórios. `iss` e `aud` passam a ser obrigatórios quando configurados.
- JWKS remota fora do ar é `unavailable`, nunca `rejected` e nunca autenticado.
- Nenhum erro carrega chave, segredo, token ou claim.
- HS256 exige segredo de pelo menos 32 bytes.

## Migrar um token próprio de HS256 para EdDSA

1. Gerar o par Ed25519 e criar `TOKEN_SIGNING_PRIVATE_KEY` e `TOKEN_SIGNING_KEY_ID`. O segredo HS256 atual fica.
2. Fazer o deploy só de validação, com emissão ainda em HS256:

   ```ts
   verify: {
     algorithms: ['HS256', 'EdDSA'],
     keys: {
       legacy: { algorithm: 'HS256', secret: env.JWT_SECRET },
       [env.TOKEN_SIGNING_KEY_ID]: { algorithm: 'EdDSA', publicKey: env.TOKEN_SIGNING_PUBLIC_KEY },
     },
     keyIdForTokensWithoutKeyId: 'legacy', // o HS256 de hoje não tem kid
   }
   ```

3. Fazer o deploy de emissão com `sign.algorithm = 'EdDSA'`.
4. Esperar o token HS256 mais longo vencer.
5. Tirar `HS256`, a chave `legacy` e `keyIdForTokensWithoutKeyId`, e apagar o segredo antigo.

## ML-DSA (pós-quântico, piloto)

`ML-DSA-44`, `ML-DSA-65` e `ML-DSA-87` (FIPS 204, JOSE pela RFC 9964) entram como mais um algoritmo por `kid`, ao lado do EdDSA:

```ts
const pair = await generateTokenKeyPair({ algorithm: 'ML-DSA-65' }) // privada = semente PKCS#8 (54 bytes), pública = SPKI (1.974 bytes)
createTokenSigner({ algorithm: 'ML-DSA-65', keyId: 'pq-2026-12', privateKey: pair.privateKey })
createTokenVerifier({ algorithms: ['EdDSA', 'ML-DSA-65'], keys: { 'pq-2026-12': { algorithm: 'ML-DSA-65', publicKey: pair.publicKey } } })
```

- Precisa de Bun 1.4+ ou Node 24.7+. No Bun 1.3 qualquer uso de ML-DSA lança `CryptographyConfigurationError` (nunca cai para outro algoritmo); `isTokenAlgorithmAvailable('ML-DSA-65')` diz antes.
- Só por chave local: a JWKS remota é a do Keycloak, que ainda não assina com ML-DSA.
- O token ML-DSA-65 tem cerca de 4,5 KB: não cabe em cookie de 4 KB. Use em cabeçalho `Authorization`.

## Keycloak e chave local juntos

Configure `jwksUrl` com `issuer` e `audience`. O `kid` local valida pela chave local, e qualquer outro
vai à JWKS. Essa parte é o `@adatechnology/keycloak-jwt`, com cache, limite de resposta e
`unavailable`.

## Segredos guardados

Escrever é sempre o envelope do `@adatechnology/secret-envelope` (AES-256-GCM, `keyId`, AAD obrigatório).
Os formatos antigos só se leem, para a migração reler cada linha e regravar no envelope:

```ts
const crypto = createCryptography({
  secrets: {
    keyRing: { activeKeyId: 'k-2026-12', keys: { 'k-2026-12': chave32Bytes } },
    legacy: { scryptAesGcm: { secret: env.APP_SECRET, salt: 'fiscal-cert' } },
  },
})

const plaintext = crypto.secrets.openLegacy({ format: 'scrypt-aes-gcm', sealed: linha.valor })
const envelope = await crypto.secrets.seal({ plaintext, additionalAuthenticatedData: aadDaLinha })
```

| Formato           | De onde                                                        | Texto gravado                                                              | Chave                                           |
| ----------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------- |
| `infra-secret-v1` | `infraSecretCipher` do `@adatechnology/infra-module` (api-ada) | `v1.<keyId>.<iv>.<tag>.<dados>` em base64url, AAD com provedor e workspace | os 32 bytes da `INFRA_SECRET_ENCRYPTION_KEY`    |
| `scrypt-aes-gcm`  | `SecretCipher` do comandada                                    | `<iv>.<tag>.<dados>` em base64, sem AAD                                    | `scrypt(APP_SECRET, sal, 32)`, derivada uma vez |

Falha de leitura é `CryptographyInputError` com `legacy_malformed`, `legacy_key_mismatch` ou
`legacy_authentication_failed`; formato não configurado é `CryptographyConfigurationError`. Nenhum erro
carrega chave, segredo ou texto cifrado.

## Senhas

argon2id pelo `Bun.password`. O custo padrão é o do próprio Bun (64 MiB, 2 passagens), que é o que a
api-ada já grava; abaixo do piso da OWASP (19 MiB, 2 passagens) a configuração é recusada.

```ts
const passwords = createPasswords() // ou createCryptography({ passwords: { memoryCost, timeCost } })

const hash = await passwords.hash(senha)
const result = await passwords.verify({ hash: usuario.passwordHash, password: senha })
if (result.valid && result.needsRehash) await usuarios.trocarHash(usuario.id, await passwords.hash(senha))
```

- `needsRehash` é verdadeiro para hash mais fraco que a configuração, bcrypt e argon2i/argon2d. Hash
  mais forte (o `argon2` do npm grava `t=3,p=4`) nunca é rebaixado.
- Hash corrompido ou de formato desconhecido é `{ valid: false }`, nunca exceção: uma linha ruim não
  vira 500 no login.
- Senha vazia ou com mais de 1.024 caracteres é `CryptographyInputError`, sem a senha no erro.
