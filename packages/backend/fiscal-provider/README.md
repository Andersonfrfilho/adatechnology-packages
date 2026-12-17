# @adatechnology/fiscal-provider

Emissão de **documentos fiscais brasileiros** direto na SEFAZ/prefeitura, **sem intermediários**.
TypeScript, roda em Node e Bun.

- **NFC-e** (modelo 65) — venda ao consumidor
- **NF-e** (modelo 55) — B2B / interestadual
- **NFS-e** (ABRASF 2.04) — serviços, direto na prefeitura
- **NFS-e Nacional** (Sefin Nacional) — serviços pelo Sistema Nacional, com DANFSe em PDF → [guia](./docs/nfse-nacional.md)
- **NFS-e Nacional** — emissão e cancelamento direto na API Sefin Nacional (gov.br/nfse), sem intermediário
- **CT-e** (modelo 57) — transporte
- **SAT** (CF-e) — São Paulo (equipamento)

Inclui: assinatura digital A1 (RSA-SHA1 XML-DSig), **grupo IBS/CBS da Reforma Tributária (NT 2025.002)**,
QR Code NFC-e, DANFE/DANFCE em PDF, cancelamento, verificação de QR Code e orientações de erro (`errorHint`).

---

## Instalação

```bash
npm i @adatechnology/fiscal-provider
# ou: pnpm add / bun add
```

Dependências nativas já inclusas (`node-forge`, `xml-crypto`, `fast-xml-parser`, `pdfkit`, `qrcode`).

---

## Uso básico

```ts
import { createFiscalProvider, type NfceConfig } from '@adatechnology/fiscal-provider'

const config: NfceConfig = {
  model: 'nfce',
  environment: 'producao',          // 'homologacao' para testes
  cnpj: '61156864000191',
  inscricaoEstadual: '154336693112',
  razaoSocial: 'Minha Empresa LTDA',
  uf: 'SP',
  municipio: 'RIBEIRAO PRETO',
  codigoMunicipio: '3543402',        // IBGE 7 dígitos
  cep: '14076400',
  logradouro: 'Av Mogiana',
  numero: '2296',
  bairro: 'Independencia',
  crt: '1',                          // 1=Simples 2=Simples excesso 3=Normal
  certificadoBase64: '<base64 do .pfx>',
  certificadoSenha: '<senha>',
  serie: '1',
  numeroNf: 1,
  cscId: '1',                        // do credenciamento SEFAZ
  cscToken: '<token CSC>',
}

const provider = createFiscalProvider(config)

// Emitir
const result = await provider.emit({
  referenceId: 'PEDIDO-001',
  config,
  totalAmount: 100.0,
  discountAmount: 0,
  items: [{
    codigo: '001', descricao: 'Produto', ncm: '21069090', cfop: '5102',
    cst: '102',                      // Simples → CSOSN; Normal → CST
    unidade: 'UN', quantidade: 1, valorUnitario: 100.0, valorTotal: 100.0,
  }],
  payments: [{ method: 'pix', amount: 100.0 }],
})

if (result.success) {
  console.log(result.chaveAcesso, result.protocolo)
  console.log(result.qrCodeUrl)      // NFC-e
  console.log(result.xmlAutorizado)  // nfeProc (NFC-e e NF-e)
  console.log(result.cupomPdf?.base64) // DANFCE em PDF (base64)
} else {
  console.log(result.errorCode, result.errorMessage)
  console.log(result.errorHint)      // orientação acionável, ex: "[Ambiente: PRODUCAO] ..."
}
```

### Cancelar

```ts
// NFC-e / NF-e — protocolo obrigatório; janela legal (NFC-e SP ~30 min)
await provider.cancel({
  chaveAcesso: '44 dígitos',
  protocolo: 'nProt da autorização',
  justificativa: 'Erro na emissão do documento fiscal',  // mín. 15 caracteres
  config,
})
```

O cancelamento usa a **hora da SEFAZ** (não o relógio local) e re-tenta automaticamente em
rejeições de data (cStat 577/578) — robusto contra clock skew de servidores/containers.

### Testar conexão

```ts
const status = await provider.testConnection({ config })  // { ok, message }
```

---

## Reforma Tributária (IBS/CBS)

A partir de 2026 a SEFAZ exige o grupo **IBS/CBS** por item (NT 2025.002) — a lib gera
automaticamente (CST 000, alíquotas de transição). Para sobrescrever:

```ts
const config: NfceConfig = {
  // ...
  ibsCbs: { cst: '000', classTrib: '000001', pIbsUf: 0.1, pIbsMun: 0.0, pCbs: 0.9 },
}
```

---

## Outros modelos (resumo)

```ts
import { type NfeConfig, type NfseConfig, type SatConfig } from '@adatechnology/fiscal-provider'

// NF-e (55): precisa de nfeData.destinatario + naturezaOperacao no emit()
// NFS-e (ABRASF): NfseConfig com webserviceUrl, inscricaoMunicipal, codigoServico, aliquotaIss
// NFS-e Nacional: NfseNacionalConfig + nfseNacionalData (DPS). Guia completo: docs/nfse-nacional.md
// SAT (SP): SatConfig com satUrl (middleware local), activationCode, signatureAC
```

### NFS-e Nacional (sem intermediário)

```ts
import { createFiscalProvider, type NfseNacionalConfig } from '@adatechnology/fiscal-provider'

const config: NfseNacionalConfig = {
  model: 'nfse-nacional',
  environment: 'homologacao', // produção restrita do Sistema Nacional; 'producao' emite nota real
  cnpj: '11222333000181', // fictício
  certificadoBase64, // A1 (.pfx) do prestador
  certificadoSenha,
  codigoMunicipioEmissor: '3550308',
  opcaoSimplesNacional: '3', // ME/EPP
  regimeApuracaoSimples: '1',
}

const provider = createFiscalProvider(config)
const result = await provider.emit({
  referenceId: 'pedido-1', items: [], payments: [], totalAmount: 0, discountAmount: 0, config,
  nfseNacionalData: {
    numeroDps: 1, // único por série e prestador: quem chama controla
    tomador: { documento: '52998224725', nome: 'Pessoa Exemplo' }, // fictício
    servico: {
      codigoTributacaoNacional: '160201', codigoNbs: '105011900', // obrigatório no 1.02 com IBS/CBS
      descricao: 'Transporte rodoviário de cargas', codigoMunicipioPrestacao: '3550308', valor: 1346.93,
    },
    // IBS/CBS sem padrão (>= 0.11): obrigatório com a reforma ligada; códigos do contador (estes são fictícios).
    // Para não enviar o grupo: ibscbs: false.
    ibscbs: { indicadorFinal: '1', indicadorOperacao: '123456', cst: '410', classificacaoTributaria: '654321' },
  },
})
// result.chaveAcesso (50 posições [0-9A-Z]), result.xmlAutorizado; recusa vem em result.errorCode/errorMessage
```

Cancelamento: `provider.cancel({ chaveAcesso, justificativa /* 15–255 */, codigoCancelamento: '1' | '2' | outro→9, config })`.
Teste de conexão (certificado + mTLS, sem emitir): `provider.testConnection({ config })`.

---

## NFS-e Nacional (resumo)

```ts
import { NfseNacionalProvider, renderNfseNacionalDanfse } from '@adatechnology/fiscal-provider'

const provider = new NfseNacionalProvider()
const result = await provider.emit({ referenceId, items: [], payments: [], totalAmount: 0, discountAmount: 0, config, nfseNacionalData })
if (result.success) {
  // guarde result.chaveAcesso (50 posições, dígitos ou letras) e result.xmlAutorizado
  const { bytes } = await renderNfseNacionalDanfse({ xml: result.xmlAutorizado! })
}
await provider.consult({ config, chaveAcesso })        // authorized | cancelled | not_found | ...
await provider.cancel({ chaveAcesso, justificativa, codigoCancelamento: '1', config }) // 15 a 255 caracteres
```

Pontos que mais pegam: a **versão do leiaute** (`layoutVersion`: 1.02 em homologação, porque a produção restrita recusa
1.00/1.01 com `E1235`; 1.00 em produção por padrão, como antes), o **NBS obrigatório** no 1.02 com IBS/CBS (`E0322`), o **grupo IBS/CBS sem padrão** (`indFinal`, `cIndOp`, CST e
`cClassTrib` vêm de quem emite; ausentes = `FISCAL_VALIDATION_ERROR` antes de enviar), a
**chave de acesso com letras** (50 posições `[0-9A-Z]`); falha sem resposta (5xx, timeout) é **ambígua** — não gere número novo; e o **tomador precisa de CPF ou
CNPJ**. Guia completo, receita de hospedagem, tabela de erros e exemplo executável offline:
[docs/nfse-nacional.md](./docs/nfse-nacional.md). Para agentes, há o MCP offline
[`@adatechnology/fiscal-provider-mcp`](../../mcp/fiscal-provider-mcp).

---

## Utilitários exportados

| Função | Uso |
|---|---|
| `createFiscalProvider(config)` | fábrica do provider por `config.model` |
| `verifyQrCode({ qrCodeUrl, cscToken })` | valida estrutura + dígito verificador + hash/CSC do QR |
| `buildCupomPdf(...)` / `buildDanfce(...)` | DANFCE (PDF / ASCII) |
| `validateCertificate(base64, senha)` | valida o A1 (CNPJ, validade, ICP-Brasil) |
| `consultarCnpj(cnpj)` | dados públicos do CNPJ (BrasilAPI/ReceitaWS) |
| `importarNfeXml(xml)` | parse de NF-e/NFC-e recebida |
| `resolveErrorHint(cStat, ambiente)` | orientação em pt-BR para o cStat |
| `isChaveDvValid(chave)` | valida dígito verificador (mód. 11) da chave |
| `isCnpjValid(cnpj)` | valida CNPJ (inclusive o alfanumérico) pelo dígito verificador |
| `NfseNacionalProvider` | NFS-e Nacional: `emit`, `cancel`, `consult`, `testConnection` (mTLS, transporte injetável) |
| `buildNfseNacionalDps(config, data)` | monta a DPS (Id de 45 caracteres, XML 1.00/1.01/1.02), sem assinar nem enviar |
| `resolveNfseNacionalLayout(config)` | versão do leiaute e se os campos da reforma vão no DPS |
| `buildNfseNacionalCancelEvent(config, input)` | monta o pedido de cancelamento (evento 101101), sem assinar |
| `loadNfseNacionalCertificate(pfx, senha)` / `signNfseNacionalXml(xml, tag, cert)` | abre o A1 e assina a DPS/evento (RSA-SHA256) |
| `deriveNfseNacionalDpsNumber(seed)` | número de DPS estável por semente (reenvio idempotente) |
| `isAmbiguousNfseNacionalFailure(result)` | falha em que a nota pode ter sido emitida (5xx, `E0014`, duplicidade): reconciliar antes de reenviar |
| `renderNfseNacionalDanfse({ xml, cancelled? })` | DANFSe em PDF a partir do XML autorizado (legenda de homologação inclusa; `cancelled: true` carimba `CANCELADA` sem tocar no XML) |
| `NFSE_NACIONAL_BASE_URL` | URLs da API por ambiente (produção e produção restrita) |

---

## Pré-requisitos por modelo

- **NFC-e/NF-e:** certificado e-CNPJ A1 válido + credenciamento na SEFAZ do estado (homologação e produção são **separados**). NFC-e exige **CSC** (Id + Token) do credenciamento.
- **NFS-e (ABRASF):** URL do webservice + inscrição municipal do município.
- **NFS-e Nacional:** certificado e-CNPJ A1 do prestador, município aderente ao Emissor Nacional, `cTribNac` de 6 dígitos, NBS,
  regime tributário, série e numeração da DPS **controladas por quem chama**, e tomador com CPF/CNPJ (não há tomador não
  identificado). **Sem** URL de prefeitura nem inscrição municipal. Detalhes em [docs/nfse-nacional.md](./docs/nfse-nacional.md).
- **SAT:** equipamento + middleware HTTP local.

---

## Erros comuns (cStat)

| cStat | Causa | Ação |
|---|---|---|
| 245 | CNPJ não credenciado | credenciar no PFE (homolog/prod separados) |
| 462/464 | CSC (Id não cadastrado / hash difere) | usar o par cscId+cscToken correto do ambiente |
| 209 | IE inválida | conferir IE no cadastro estadual |
| 1115 | IBS/CBS ausente | atualizar a lib (grupo obrigatório em 2026) |
| 577/578 | data do evento (cancel) | tratado automaticamente (retry + hora SEFAZ) |

O campo `result.errorHint` já traz a orientação pronta para exibir ao usuário.

---

## Licença

MIT © Ada Technology
