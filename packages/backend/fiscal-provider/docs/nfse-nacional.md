# NFS-e Nacional (Sistema Nacional NFS-e / Sefin Nacional)

Guia do `NfseNacionalProvider` do `@adatechnology/fiscal-provider`. Tudo o que está aqui foi conferido no código do pacote
(versão 0.10.x) ou rodando-o, e o que está marcado como **medido** foi reproduzido na produção restrita da Sefin Nacional
em dez/2026. O que foi confirmado e o que ainda não está em [Confirmado e não confirmado](#confirmado-e-não-confirmado).

> **Não confunda com a NFS-e ABRASF** (`model: 'nfse'`, `NfseProvider`): aquela fala com o webservice de cada prefeitura
> (URL do webservice + inscrição municipal). A nacional fala com uma API única do governo federal e **não usa inscrição
> municipal nem URL de prefeitura**.

## Exemplo executável (offline)

[`docs/nfse-nacional-exemplo.ts`](./nfse-nacional-exemplo.ts) percorre emitir → DANFSe → consultar → cancelar com um
certificado **autoassinado gerado na hora** e um transporte falso. Nada sai do processo.

```bash
bun docs/nfse-nacional-exemplo.ts
```

Saída verificada:

```
POST /nfse  → DPS assinada? true | versao 1.02
emit        → { success: true, chaveAcesso: "35503082211222333000181000000000000126118345436G10", numero: 126 }
DANFSe      → %PDF- 1 página(s)
consult     → authorized
cancel      → true
consult     → cancelled
```

## Pré-requisitos reais

O SDK só confere **formato**. Estes itens são seus:

| Pré-requisito | Detalhe | O SDK confere? |
|---|---|---|
| Certificado **A1 (e-CNPJ)** do prestador | `.pfx` em base64 + senha. O CN do certificado precisa conter o CNPJ do prestador | Só em `testConnection()` (abre o PFX, validade e CNPJ no CN) |
| Município **aderente ao Emissor Nacional** | Se o município não usa o Emissor Nacional, este caminho não serve (use ABRASF ou o provedor municipal) | **Não** |
| `codigoMunicipioEmissor` | Código IBGE de 7 dígitos | Sim (formato) |
| `cTribNac` | Código de tributação nacional de **6 dígitos** (`servico.codigoTributacaoNacional`). Não é CNAE | Sim (6 dígitos), não contra tabela |
| NBS | 9 dígitos sem pontos (`servico.codigoNbs`). Vai no XML com a reforma tributária ligada e é **obrigatório no leiaute 1.02 com IBS/CBS** (ver abaixo). Código inexistente na tabela: `E0316` (medido) | Sim (9 dígitos e presença no 1.02), não contra tabela |
| Regime | `opcaoSimplesNacional` `'1'` não optante · `'2'` MEI · `'3'` ME/EPP; `regimeApuracaoSimples` (regApTribSN) para ME/EPP | Só os valores aceitos pelo tipo |
| **Série e número da DPS** | O SDK **não guarda contador**: quem chama persiste o número por série e prestador (ou o deriva, ver [idempotência](#idempotência-e-falha-ambígua)) | Formato (série 1–5 dígitos, número 1–15) |
| **Tomador com CPF ou CNPJ** | Ver [limitação](#limitação-tomador-obrigatório) | Sim |

## Configuração

```ts
import { NfseNacionalProvider, type NfseNacionalConfig } from '@adatechnology/fiscal-provider'

const config: NfseNacionalConfig = {
  model: 'nfse-nacional',
  environment: 'homologacao',        // 'producao' só depois de validar tudo em homologação
  cnpj: '11222333000181',            // o mesmo do certificado A1
  certificadoBase64: process.env.NFSE_PFX_BASE64!, // do cofre de segredos, nunca do repositório
  certificadoSenha: process.env.NFSE_PFX_PASSWORD!,
  codigoMunicipioEmissor: '3550308',
  opcaoSimplesNacional: '3',
  regimeApuracaoSimples: '1',
  // serieDps: '1',                  // padrão '1'
  // camposReformaTributaria: ...,   // padrão: ligado em homologação, desligado em produção
  // layoutVersion: '1.02',          // padrão: '1.02' em homologação, '1.00' em produção (ver "versão do leiaute")
  // baseUrl: '...',                 // sobrescreve a origem da API (testes/proxy), sem barra no fim
  // timeoutMs: 30000,               // padrão 30000
}

const provider = new NfseNacionalProvider() // ou createFiscalProvider(config)
```

| Ambiente | `tpAmb` | URL base |
|---|---|---|
| `homologacao` | `2` (produção restrita, sem valor fiscal) | `https://sefin.producaorestrita.nfse.gov.br/SefinNacional` |
| `producao` | `1` | `https://sefin.nfse.gov.br/SefinNacional` |

As URLs estão em `NFSE_NACIONAL_BASE_URL`. **Nunca teste contra produção**: a nota tem valor fiscal.

## Fluxo

### 1. Emitir

```ts
const result = await provider.emit({
  referenceId: 'pedido-0001',        // só para log
  items: [], payments: [], totalAmount: 0, discountAmount: 0, // exigidos pelo tipo; a nacional não os usa
  config,
  nfseNacionalData: {
    numeroDps: '224673834431552',
    tomador: { documento: '52998224725', nome: 'Fulano de Tal' },
    servico: {
      codigoTributacaoNacional: '090101',
      codigoNbs: '105011900',        // obrigatório no 1.02 com IBS/CBS; o da sua atividade é com o contador
      descricao: 'Hospedagem — 2 diárias',
      codigoMunicipioPrestacao: '3550308',
      valor: 640,
    },
    // Obrigatório com a reforma ligada (homologação), sem padrão no SDK. Códigos FICTÍCIOS: os seus vêm do contador.
    ibscbs: { indicadorFinal: '1', indicadorOperacao: '123456', cst: '410', classificacaoTributaria: '654321' },
  },
})
```

O que acontece (`emit`): monta a DPS → assina com o A1 (RSA-SHA256, `infDPS`) → compacta (gzip + base64) →
`POST {base}/nfse` por mTLS.

- **Autorizada** (`success: true`): `chaveAcesso` (**50 posições, dígitos ou letras maiúsculas** `[0-9A-Z]`, não 44; a
  produção restrita devolve chaves com letras, ex. terminando em `…G10`), `numeroDocumento` (número, lido do `<nNFSe>`),
  `serie` e `xmlAutorizado`. Guarde `chaveAcesso` e `xmlAutorizado`. Confira que `chaveAcesso` veio preenchido: o SDK o
  repassa só se a API o mandar como texto. Avisos da API (`alertas`) ficam em `rawResponse`.
- **Recusada** (`success: false`): `errorCode` é o primeiro código da lista de erros da API (ex.: `E1235`);
  `errorMessage` junta `[codigo] descrição complemento` de todos. Sem corpo de erro reconhecido, `errorCode` vira
  `HTTP_<status>` e `errorMessage` traz o corpo truncado em 500 caracteres.
- **Entrada inválida** (`FISCAL_VALIDATION_ERROR`) ou sem `nfseNacionalData` (`MISSING_NFSE_NACIONAL_DATA`): volta como
  falha **sem chamar a API**.
- **Entrada inválida** inclui o leiaute 1.02 com IBS/CBS sem `codigoNbs`: o SDK recusa antes de enviar, com a mensagem
  citando `E0322` e `field: 'servico.codigoNbs'`.
- **Entrada inválida** inclui o grupo IBS/CBS incompleto ou fora do formato (ver "IBS/CBS sem padrão" abaixo):
  `field: 'ibscbs.indicadorFinal' | 'ibscbs.indicadorOperacao' | 'ibscbs.cst' | 'ibscbs.classificacaoTributaria'`.
- **Falha de rede, timeout ou TLS**: o provider **lança** (`FiscalConnectionError`, `FiscalTimeoutError`), não devolve
  `FiscalResult`. Trate a exceção como ambígua (ver abaixo).

### 2. DANFSe em PDF

```ts
import { renderNfseNacionalDanfse } from '@adatechnology/fiscal-provider'

const { bytes, pageCount } = await renderNfseNacionalDanfse({
  xml: result.xmlAutorizado!,
  logo: logoPngOuJpeg,               // opcional; ilegível = cabeçalho sem logo
  notice: 'PDF gerado a partir do XML autorizado.', // opcional
  cancelled: false,                  // true: carimbo "CANCELADA" em diagonal em todas as páginas
})
```

- É um DANFSe **gerado pelo SDK a partir do XML autorizado, não o documento oficial do portal**; use `notice` para dizer isso.
- Quando o XML tem `tpAmb` 2, o PDF sai com a legenda `AMBIENTE DE PRODUÇÃO RESTRITA - SEM VALOR FISCAL`
  (`NFSE_NACIONAL_DANFSE_HOMOLOGATION_LEGEND`). O QR aponta para a Consulta Pública
  (`NFSE_NACIONAL_CONSULTA_PUBLICA_URL` + chave; prefixo configurável por `consultaUrlPrefix`).
- XML malformado ou sem chave: `NfseDanfseXmlInvalidError`.
- `parseNfseNacionalXmlForDanfse(xml)` devolve só os dados que o PDF imprime.
- IBS/CBS: CST, `cClassTrib` e `cIndOp` saem com a descrição da tabela só quando o SDK conhece o código
  (hoje: CST `000`, `cClassTrib` `000001`, `cIndOp` `070101`); código desconhecido sai como `Cód. 123456`, sem descrição.
- `cancelled: true` carimba `CANCELADA` no PDF. O XML autorizado não muda (o PDF é desenhado a partir dele); quem chama
  decide pelo resultado de `consult` (`status: 'cancelled'`, evento 101101) — o render não consulta a Sefin.

### 3. Consultar

```ts
const consulta = await provider.consult({ config, chaveAcesso })
```

| `status` | Significado |
|---|---|
| `authorized` | Nota existe e está autorizada (`numeroDocumento` como **texto**, `autorizadaEm` ISO UTC, `valorServico`, `xmlAutorizado`) |
| `cancelled` | Nota existe e há evento de cancelamento 101101. Vence `authorized`: o XML da nota continua com `cStat` 100 depois de cancelada |
| `not_found` | A API respondeu 404 para a chave |
| `invalid_key` | A chave não tem 50 caracteres `[0-9A-Z]` (não chama a rede; minúsculas são recusadas) |
| `malformed` | A API respondeu 200 mas o XML não prova a autorização (sem `cStat` 100, `nNFSe` ou `dhProc`) |
| `error` | Status HTTP inesperado (`httpStatus`): ambíguo, tente depois |

Falha de rede ou TLS também lança aqui.

### 4. Cancelar

```ts
const cancelamento = await provider.cancel({
  chaveAcesso,
  justificativa: 'Emitida por engano no teste de exemplo', // 15 a 255 caracteres
  codigoCancelamento: '1',
  config,
})
```

- Motivo: `'1'` erro na emissão · `'2'` serviço não prestado · **qualquer outro valor (inclusive `'3'`–`'5'` e ausente) vira
  `'9'` (outros)**.
- `justificativa` fora de 15–255 caracteres ou chave fora de 50 caracteres `[0-9A-Z]`: falha de validação, sem chamar a API.
- O `pedRegEvento` sai com `versao="1.02"` quando a DPS da configuração sai em 1.02 (padrão em homologação) e `1.01` nos
  demais casos, como antes. **A versão aceita para o evento não foi medida** (ver o fim do guia).
- Envia o evento `e101101` assinado em `POST {base}/nfse/{chave}/eventos`. Sucesso traz `xmlEvento`; guarde-o.

### 5. Testar a conexão

`provider.testConnection({ config })` abre o certificado, confere a validade e se o CN contém o CNPJ, e faz um `GET /dps/{id
inexistente}` por mTLS: 401/403 reprova; qualquer outro status prova que a API respondeu. **Não emite nada**, mas fala com o
Sistema Nacional: rode só no ambiente de homologação.

## Idempotência e falha ambígua

A numeração é sua. Falha em que **a nota pode ter sido emitida** (resposta perdida, 5xx, timeout) não pode virar um número
novo, ou a nota sai em duplicidade.

```ts
import {
  deriveNfseNacionalDpsNumber,
  isAmbiguousNfseNacionalFailure,
} from '@adatechnology/fiscal-provider'

// Mesma semente (ex.: id do pedido) → mesmo número de 1 a 15 dígitos. Segundo o comentário do SDK, a API reconhece o
// reenvio como a mesma DPS (não confirmado contra a API real: ver "Confirmado e não confirmado").
const numeroDps = deriveNfseNacionalDpsNumber('pedido-0001')

try {
  const result = await provider.emit(/* ... com numeroDps ... */)
  if (!result.success && isAmbiguousNfseNacionalFailure(result)) {
    // reconciliar antes de qualquer coisa: reenviar a MESMA DPS ou consultar
  }
} catch (error) {
  // FiscalTimeoutError / FiscalConnectionError: também ambíguo; trate igual
}
```

- `isAmbiguousNfseNacionalFailure(result)` é `true` quando `errorCode` é vazio, começa com `HTTP_5`, é `E0014`
  (`NFSE_NACIONAL_DPS_ALREADY_ISSUED_CODE`), **ou** a `errorMessage` contém "duplic" (sem diferenciar caixa).
- **Não classifica exceções**: timeout e erro de conexão chegam como exceção, não como `FiscalResult`. Quem chama decide.
- **E0014** (DPS já convertida em NFS-e, segundo guias de terceiros): desde a 0.10 o SDK o reconhece **pelo código**,
  qualquer que seja a mensagem. A ação é consultar a nota e adotá-la, **não renumerar**. Mas `consult` exige a chave de
  acesso, que você só tem se a emissão anterior chegou a devolvê-la: guarde a chave assim que a tiver e, se não a tem, veja
  [Confirmado e não confirmado](#confirmado-e-não-confirmado).
- `deriveNfseNacionalDpsNumber` usa 48 bits do SHA-256 (valores até ≈ 2,8 × 10^14, mínimo 1): colisões entre sementes
  distintas são possíveis (esperadas na casa das dezenas de milhões de sementes); para volume alto prefira um contador
  persistido por série.

## Reforma tributária e versão do leiaute

`layoutVersion` (`'1.00' | '1.01' | '1.02'`) e `camposReformaTributaria` decidem a DPS (`resolveNfseNacionalLayout(config)`
devolve `{ versao, camposReformaTributaria }` sem montar nada):

| Configuração | `versao` | Campos |
|---|---|---|
| homologação, nada informado (**padrão**) | `1.02` | `finNFSe`, `indDest`, grupo `IBSCBS` (**sem padrão**: `indFinal`, `cIndOp`, CST e `cClassTrib` obrigatórios, ver abaixo) e `cNBS` **obrigatório** |
| produção, nada informado (**padrão**, igual à 0.9) | `1.00` | nenhum desses; `codigoNbs` é **descartado em silêncio** |
| produção, `camposReformaTributaria: true` (igual à 0.9) | `1.01` | os da reforma; `cNBS` se informado |
| qualquer ambiente, `camposReformaTributaria: false` | `1.00` | nenhum |
| `layoutVersion: '1.02'` ou `'1.01'` | o pedido | os da reforma, salvo `camposReformaTributaria: false` |
| `layoutVersion: '1.00'` | `1.00` | nenhum; com `camposReformaTributaria: true` é recusado (`field: 'layoutVersion'`) |

Por que o padrão de homologação mudou para 1.02 (**medido** na produção restrita,
`https://sefin.producaorestrita.nfse.gov.br/SefinNacional`, dez/2026):

- `versao="1.00"` e `versao="1.01"` no `<DPS>` são recusadas com `E1235` (padrão `TVerNFSe` do esquema); `versao="1.02"`
  é aceita, **no mesmo endereço** (não foi preciso outra URL).
- Com 1.02 e o grupo `IBSCBS`, sem `cNBS` a Sefin recusa com `E0322`. Por isso o SDK recusa antes de enviar
  (`FISCAL_VALIDATION_ERROR`, `field: 'servico.codigoNbs'`). Com `data.ibscbs: false` o NBS não é exigido.
- NBS `101010100` é recusado com `E0316` (inexistente); com `105011900` a nota foi autorizada (HTTP 201). Isso só prova que
  o código existe na tabela, **não** que serve à sua atividade.
- A chave de acesso autorizada tinha 50 posições **com letras**; o SDK aceita `[0-9A-Z]{50}` em `consult`, `cancel` e no
  DANFSe (`NFSE_NACIONAL_ACCESS_KEY_PATTERN`).
- O atributo `versao` fica na raiz `<DPS>`, **fora do `infDPS` assinado**: trocar a versão não mexe na assinatura.

Produção: o padrão continua o da 0.9 (1.00 sem os campos da reforma). O comentário do SDK diz que a produção real recusa a
DPS 1.01 com `E1235` ("invalid child element 'finNFSe'"); **a versão que a produção real aceita hoje não foi medida** (não se
testa em produção). Quando for necessário, passe `layoutVersion` explicitamente.

- `data.ibscbs: false` omite só o grupo `IBSCBS` (mantém `finNFSe` e `indDest`).

### IBS/CBS sem padrão (desde a 0.11)

Até a 0.10, grupo `IBSCBS` vazio saía com `indFinal` 0, `cIndOp` **070101 ("transporte de carga")**, CST 000 e
`cClassTrib` 000001 ("tributação integral") — e isso aparecia no DANFSe de qualquer serviço, inclusive hospedagem
(medido em homologação). São decisão fiscal de quem emite, então **não têm mais padrão**: com a reforma ligada
(`camposReformaTributaria`, 1.01 ou 1.02) e sem `ibscbs: false`, os quatro são obrigatórios e o SDK recusa antes de
enviar (`FISCAL_VALIDATION_ERROR`, `field` = o primeiro que falta, mensagem lista todos):

| Campo | Tag | Formato |
|---|---|---|
| `ibscbs.indicadorFinal` | `indFinal` | `'0'` ou `'1'` |
| `ibscbs.indicadorOperacao` | `cIndOp` | 6 dígitos |
| `ibscbs.cst` | `CST` | 3 dígitos |
| `ibscbs.classificacaoTributaria` | `cClassTrib` | 6 dígitos |

O SDK confere só o formato, não a tabela. Ficam fixos, por serem estruturais neste builder: `finNFSe` 0 (só emite NFS-e
regular, sem substituição) e `indDest` 0 (não há destinatário diferente do tomador). Migração: passe os quatro códigos que
o contador indicar, ou `ibscbs: false` para não enviar o grupo.

## Limitação: tomador obrigatório

`tomador.documento` precisa ter 11 (CPF) ou 14 (CNPJ) dígitos depois de remover pontuação. Vazio ou de outro tamanho
**lança** `tomador.documento deve ser CPF (11) ou CNPJ (14 dígitos)`; via `emit()` isso volta como
`FISCAL_VALIDATION_ERROR` sem chamar a API. **Não há como emitir para tomador não identificado.**

- O SDK confere só o tamanho, não o dígito verificador: valide antes (`isCnpjValid` está exportado; CPF não).
- O tomador é lido só em dígitos: **CNPJ alfanumérico não funciona como tomador** (as letras seriam removidas e o tamanho
  quebraria). O CNPJ do **prestador** aceita alfanumérico.

## Segurança

- **Certificado e senha nunca em log, erro, issue ou repositório.** Venham de cofre/variável de ambiente. Os erros de
  carga do PFX (`CERT_LOAD_ERROR`) trazem a causa, mas não o conteúdo.
- **O transporte padrão valida o certificado do servidor** (desde a 0.10; `rejectUnauthorized: true` no caminho Bun e no
  `node:https`). A Sefin Nacional usa cadeia pública (AC SERPRO AR46 OV TLS CA 2025 → GlobalSign Root R46), que está no
  trust store do Node e do Bun; conferido com `openssl s_client` nos dois endereços. As SEFAZ estaduais (NFC-e, NF-e, CT-e,
  MDF-e) continuam sem validar, porque a cadeia ICP-Brasil não está no trust store padrão.
- O transporte é injetável (`new NfseNacionalProvider({ transport, clock })`), que é como se testa sem rede. Em testes,
  use um certificado autoassinado gerado na hora (ver o exemplo) e **nunca** um certificado real.
- **Nunca teste contra produção.** `testConnection`, `emit`, `cancel` e `consult` falam com a API real se não houver
  transporte injetado.
- O XML assinado não pode ser alterado depois de montado (a canonicalização é idêntica ao texto).

## Receita: hospedagem (Simples Nacional)

Verificado: esta DPS sai bem formada (rodando `buildNfseNacionalDps`).

```ts
const config = {
  model: 'nfse-nacional', environment: 'homologacao', cnpj: '11222333000181',
  certificadoBase64: '…', certificadoSenha: '…',
  codigoMunicipioEmissor: '3550308',
  opcaoSimplesNacional: '3',   // ME/EPP
  regimeApuracaoSimples: '1',  // confirme com o contador
} satisfies NfseNacionalConfig

const data = {
  numeroDps: deriveNfseNacionalDpsNumber('reserva-123'),
  tomador: { documento: '52998224725', nome: 'Hóspede Exemplo' },
  servico: {
    codigoTributacaoNacional: '090101', // exemplo; confirme para o seu município
    codigoNbs: '105011900',             // existe na tabela (aceito em homologação); o da sua atividade é com o contador
    descricao: 'Hospedagem — 2 diárias',
    codigoMunicipioPrestacao: '3550308',
    valor: 640,
  },
  percentualTributosSimples: 4.5,        // padrão do SDK (4.50): substitua pelo valor correto da empresa
  // Sem padrão no SDK: os quatro códigos da operação de hospedagem vêm do contador. Estes são FICTÍCIOS
  // (não use 070101/000001 por costume: 070101 é transporte de carga).
  ibscbs: { indicadorFinal: '1', indicadorOperacao: '123456', cst: '410', classificacaoTributaria: '654321' },
} satisfies NfseNacionalData
```

No Simples, **não informe `issqn.aliquota`**: o SDK envia `pAliq` sempre que ela é passada (não a omite sozinho para
optante). O padrão de `issqn` é `{ tipo: '1', retido: false }`. Se o código e o NBS acima servem ao seu município e à sua
atividade é uma pergunta para o contador: o SDK só confere formato.

## Erros

`result.errorCode` / `errorMessage`. **Nenhum código `E****` abaixo é oficial**: o Swagger e o manual do Sistema Nacional só
abrem com certificado (mTLS) e não foram lidos. Fonte `medido` = reproduzido na produção restrita (dez/2026), com a causa
isolada; `terceiros` = guias de terceiros.

| Código | Fonte | Causa provável | Ação |
|---|---|---|---|
| `E0004` | terceiros | `Id` do `infDPS` diverge dos campos | Gere a DPS de novo pelo builder (ele calcula o `Id` de 45 caracteres); não edite o XML |
| `E0006` | terceiros | `tpAmb` não bate com o ambiente do endpoint | Confira `environment` e `baseUrl` |
| `E0008` | terceiros | `dhEmi` posterior ao processamento | Não fixe `dataEmissao` no futuro; confira o relógio |
| `E0014` | terceiros | DPS já convertida em NFS-e | **Consulte e adote; não renumere** (`isAmbiguousNfseNacionalFailure` dá `true`) |
| `E0015` | terceiros | `dCompet` posterior a `dhEmi` | `dataCompetencia` ≤ data de emissão |
| `E0310` | terceiros | CNAE no lugar de `cTribNac` | Use o código de tributação nacional de 6 dígitos |
| `E0316` | medido | NBS inexistente na tabela (ex.: `101010100`) | Use um NBS existente e da sua atividade (contador) |
| `E0322` | medido | `cNBS` obrigatório com IBS/CBS (leiaute 1.02) | Informe `codigoNbs`; o SDK já recusa antes no 1.02 |
| `E1235` | medido + comentário do SDK | Falha de esquema: `versao` 1.00/1.01 na produção restrita (padrão `TVerNFSe`); elemento desconhecido como `finNFSe` em produção (comentário) | Homologação: `layoutVersion` 1.02 (padrão). Produção: deixe `camposReformaTributaria` desligado |
| `FISCAL_VALIDATION_ERROR` | SDK | Entrada recusada antes de enviar (inclui `ibscbs.*` ausente ou fora do formato) | A mensagem nomeia o campo; nada foi enviado |
| `MISSING_NFSE_NACIONAL_DATA` | SDK | `emit` sem `nfseNacionalData` | Passe os dados da DPS |
| `CERT_LOAD_ERROR` | SDK | PFX não abre (senha, arquivo, sem chave) | Confira base64 e senha |
| `HTTP_<status>` | SDK | Sem corpo de erro reconhecido | 5xx é ambíguo; ver idempotência |

## Utilitários exportados (NFS-e Nacional)

| Símbolo | Uso |
|---|---|
| `NfseNacionalProvider` (`emit`, `cancel`, `consult`, `testConnection`) | provider; `createFiscalProvider({ model: 'nfse-nacional', … })` também o entrega |
| `buildNfseNacionalDps(config, data, now?)` | monta a DPS (sem assinar): `{ id, xml, serie, numero }` |
| `resolveNfseNacionalLayout(config)` | `{ versao, camposReformaTributaria }` que a DPS vai usar |
| `buildNfseNacionalCancelEvent(config, { chaveAcesso, motivo, justificativa }, now?)` | monta o pedido de evento 101101 (sem assinar) |
| `loadNfseNacionalCertificate(pfxBase64, senha)` | abre o PFX e devolve chave, certificado folha, CN e validade |
| `signNfseNacionalXml(xml, 'infDPS' \| 'infPedReg', certificado)` | assina com RSA-SHA256 |
| `deriveNfseNacionalDpsNumber(seed)` | número de DPS estável por semente |
| `isAmbiguousNfseNacionalFailure(result)` | falha em que a nota pode ter nascido (inclui `E0014`) |
| `NFSE_NACIONAL_BASE_URL` | URLs por ambiente |
| `NFSE_NACIONAL_ACCESS_KEY_PATTERN`, `NFSE_NACIONAL_DPS_ALREADY_ISSUED_CODE` | formato da chave (`[0-9A-Z]{50}`) e o código `E0014` |
| `renderNfseNacionalDanfse(input)` | DANFSe em PDF a partir do XML autorizado |
| `parseNfseNacionalXmlForDanfse(xml)` / `NfseDanfseXmlInvalidError` | leitura do XML para o DANFSe |
| `NFSE_NACIONAL_CONSULTA_PUBLICA_URL`, `NFSE_NACIONAL_DANFSE_HOMOLOGATION_LEGEND` | constantes do DANFSe |
| Tipos | `NfseNacionalConfig`, `NfseNacionalData`, `NfseNacionalLayoutVersion`, `NfseNacionalLayout`, `NfseNacionalTomador`, `NfseNacionalEndereco`, `NfseNacionalConsultResult`, `NfseNacionalTransport`, `NfseNacionalProviderOptions`, `DanfseDocument`, `NfseNacionalDanfsePdf`, `RenderNfseNacionalDanfseInput` |

## Para agentes e MCP

O pacote [`@adatechnology/fiscal-provider-mcp`](../../../mcp/fiscal-provider-mcp) expõe, **offline e sem segredo**,
ferramentas para pré-visualizar a DPS, validar CPF/CNPJ, explicar erros e listar pré-requisitos. Ele **nunca** recebe
certificado ou senha e não chama a rede do governo: emitir é com o provider, no código do produto.

Regras para um agente que mexe com este pacote:

1. Não peça nem use certificado real; em testes, gere um autoassinado (ver o exemplo).
2. Não afirme um código `E****` como oficial; cite a fonte (`medido` ou `terceiros`).
3. Trate timeout e erro de conexão como ambíguos (a nota pode ter nascido) e nunca gere número de DPS novo para "tentar de novo".
4. Antes de emitir para um tomador, valide o CPF/CNPJ e exija o documento.

## Confirmado e não confirmado

**Confirmado** (medido na produção restrita, `https://sefin.producaorestrita.nfse.gov.br/SefinNacional`, dez/2026):

- `versao` 1.00 e 1.01 da DPS → `E1235`; `1.02` aceita, no mesmo endereço.
- 1.02 com `IBSCBS` sem `cNBS` → `E0322`; NBS `101010100` → `E0316`; com `105011900` a nota foi autorizada (HTTP 201).
- Chave de acesso de 50 posições com letras.
- A cadeia TLS da Sefin (produção e produção restrita) é pública e valida com o trust store do Node e do Bun.

**Não confirmado:**

- **Os códigos `E****` como oficiais**: manual e Swagger exigem mTLS e não foram lidos; os de fonte `terceiros` não foram
  reproduzidos.
- **A versão que a produção real aceita hoje** e o `E1235` de produção com campos da reforma (vem de comentário e teste do
  próprio SDK). O endereço `https://sefin.nfse.gov.br/v2`, citado por terceiros, não foi necessário na produção restrita.
- **A versão aceita no evento de cancelamento** (`pedRegEvento`): o SDK manda 1.02 quando a DPS é 1.02 e 1.01 no resto, sem
  ter medido.
- **Se o reenvio da mesma DPS devolve a nota existente ou um erro** (e qual): o SDK trata `E0014` como ambíguo, mas o
  reenvio não foi testado contra a API real. Se devolve um erro sem a chave de acesso, não há, nestas funções, um caminho
  para recuperá-la sem a chave (a consulta é por chave de acesso).
- **Questões do contador, não do SDK**: os códigos IBS/CBS (`indFinal`, `cIndOp`, CST, `cClassTrib`) da operação, o `cTribNac` e o NBS corretos para a atividade e o município (o SDK só confere
  formato; `105011900` só provou existir na tabela), se `regimeApuracaoSimples` (`regApTribSN`) é obrigatório para ME/EPP e
  qual valor, e se o município exige endereço do tomador.
- 1.02 sem o grupo `IBSCBS` (`ibscbs: false`) e 1.02 sem os campos da reforma: o SDK monta, mas não foram enviados.
- **Se o DANFSe do SDK dispensa o do portal** para fins fiscais.
- O comportamento de `testConnection` contra a API real (`GET /dps/{id inexistente}` retornar 404): só foi exercitado com transporte falso.
