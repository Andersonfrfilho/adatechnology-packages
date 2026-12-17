/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export const NFSE_NACIONAL_FLOW = `FLUXO NFS-e NACIONAL com @adatechnology/fiscal-provider (verificado no fonte, versão 0.10.x)

1. Montar: config (sem segredo aqui) + nfseNacionalData. buildNfseNacionalDps gera a DPS (Id de 45 caracteres:
   "DPS" + município(7) + tipo de inscrição(1, sempre 2 = CNPJ) + CNPJ(14) + série(5) + número(15)).
2. Emitir: NfseNacionalProvider.emit assina a DPS com o A1 (RSA-SHA256), compacta (gzip+base64) e faz POST /nfse por mTLS.
   Sucesso = chaveAcesso (50 posições, dígitos ou letras maiúsculas), numeroDocumento, serie e xmlAutorizado. Falha vem como FiscalResult.success=false
   com errorCode (código E**** da API ou HTTP_<status>).
3. Autorizada: guarde chaveAcesso e xmlAutorizado. renderNfseNacionalDanfse(xmlAutorizado) gera o PDF (DANFSe não oficial;
   em homologação sai a legenda "AMBIENTE DE PRODUÇÃO RESTRITA - SEM VALOR FISCAL").
4. Consultar: provider.consult({ config, chaveAcesso }) => authorized | cancelled | not_found | invalid_key | malformed | error.
5. Cancelar: provider.cancel({ chaveAcesso, justificativa (15 a 255), codigoCancelamento, config }). Motivo: '1' erro na emissão,
   '2' serviço não prestado; qualquer outro valor vira '9' (outros).
6. Idempotência: a numeração é de quem chama. Falha sem corpo de erro (HTTP 5xx, rede) é AMBÍGUA: a nota pode ter nascido.
   Reenvie a mesma DPS (mesmo número e série; deriveNfseNacionalDpsNumber(seed) dá número estável) ou consulte; nunca gere outro número.
   E0014 (DPS já convertida em NFS-e) também é ambíguo: consulte e adote a nota.

LIMITAÇÕES
- Tomador precisa de CPF (11) ou CNPJ (14 dígitos): sem documento o SDK lança erro; não há tomador não identificado.
- Leiaute: homologação usa versao 1.02 com finNFSe, indDest, IBSCBS e cNBS (obrigatório; E0322). A produção restrita recusa
  1.00 e 1.01 com E1235 (medido em dez/2026). Produção continua 1.00 sem os campos da reforma (1.01 se camposReformaTributaria
  for ligado). layoutVersion ('1.00' | '1.01' | '1.02') força a versão.
- IBS/CBS sem padrão (fiscal-provider >= 0.11): com a reforma ligada, indFinal, cIndOp, CST e cClassTrib são obrigatórios
  (FISCAL_VALIDATION_ERROR com field ibscbs.<campo> antes de enviar); ibscbs: false omite o grupo. Códigos do contador.
- DANFSe: renderNfseNacionalDanfse({ xml, cancelled: true }) carimba CANCELADA no PDF sem tocar no XML.
- O transporte padrão valida o certificado do servidor da Sefin (cadeia pública).
- O SDK não valida cTribNac/NBS contra tabela nenhuma (só formato) nem sabe se o município é aderente.
- Esta ferramenta MCP é offline: não usa certificado, senha nem rede. Emitir é com o provider, no seu código.
- Códigos E**** vindos de guias de terceiros não são oficiais.`
