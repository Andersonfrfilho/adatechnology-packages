export type { FiscalProvider } from './FiscalProvider.interface'

export { FiscalModel, FiscalEnvironment, PaymentMethod, CteModal, CteTipoServico, CteTomador } from './types'

export {
  MdfeTipoEmitente,
  MdfeTipoTransportador,
  MdfeTipoCarga,
  MdfeUnidadeCarga,
  MdfeTipoRodado,
  MdfeTipoCarroceria,
  MdfeTipoProprietario,
  MdfeResponsavelSeguro,
  MdfeTipoComponentePagamento,
  MdfeIndicadorPagamento,
} from './types'

export type {
  FiscalConfig,
  NfceConfig,
  NfeConfig,
  NfeDestinatario,
  NfeData,
  SatConfig,
  NfseConfig,
  NfseData,
  NotaRpConfig,
  NotaRpTomador,
  NotaRpNfseData,
  NfseNacionalConfig,
  NfseNacionalData,
  NfseNacionalLayoutVersion,
  NfseNacionalTomador,
  NfseNacionalEndereco,
  NfseCancelCode,
  FiscalItem,
  FiscalPayment,
  EmitFiscalParams,
  CancelFiscalParams,
  CloseMdfeParams,
  TestConnectionParams,
  FiscalResult,
  TestConnectionResult,
  DanfceData,
  CupomPdfData,
  // CT-e
  CteConfig,
  CteData,
  CteModalData,
  CteRodoviarioData,
  CteAereoData,
  CteAquaviarioData,
  CteFerroviarioData,
  CteParticipante,
  CteMunicipio,
  CteComponenteValor,
  CteQuantidadeCarga,
  CteDocumento,
  CteDocumentoNfe,
  CteDocumentoOutro,
  CteIcms,
  // MDF-e
  MdfeConfig,
  MdfeData,
  MdfeMunicipioCarregamento,
  MdfeMunicipioDescarga,
  MdfeCondutor,
  MdfeContratante,
  MdfeComponentePagamento,
  MdfeDadosBancarios,
  MdfeLotacao,
  MdfePagamento,
  MdfeParcelaPagamento,
  MdfeProprietarioVeiculo,
  MdfeVeiculoTracao,
  MdfeVeiculoReboque,
  MdfeSeguro,
  // NF-e Distribuição
  NfeDistribuicaoConfig,
  NfeDistribuicaoResult,
  DfeItem,
  ImportedAuthorizedNfeXml,
  ImportedUnsignedNfeXml,
  ImportedNfeEventXml,
  ImportedNfeXml,
  NfeXmlAddress,
  NfeXmlParty,
  NfeXmlProduct,
  NfeXmlVolume,
  NfeXmlTotals,
  NfeXmlProtocol,
  NfeXmlDocument,
  NfeXmlEvent,
  FiltrosDfe,
  ConsultarDFeParams,
  ConsultarPorNsuParams,
  ConsultarPorChaveParams,
} from './types'

export { isNfceSupported, NFCE_UNSUPPORTED_UFS } from './sefaz/SefazConstants'
export { buildDanfce } from './danfce/DanfceBuilder'
export { buildCupomPdf } from './danfce/CupomPdfBuilder'
export type { BuildCupomPdfParams, CupomPdfResult } from './danfce/CupomPdfBuilder'
export { buildDaccePdf } from './dacce/DaccePdfBuilder'
export type { BuildDaccePdfParams, DaccePdfResult } from './dacce/DaccePdfBuilder'
export { buildDacceSheet, DACCE_HOMOLOGATION_LEGEND } from './dacce/DacceLayout'
export { parseCorrectionLetterXml } from './dacce/CorrectionLetterXml'
export type { CorrectionLetterDocument, CorrectionLetterEnvironment } from './dacce/CorrectionLetterXml'
export { drawFiscalSheet } from './fiscal-sheet/FiscalSheetPdf'
export type {
  DrawFiscalSheetParams,
  FiscalSheetDocument,
  FiscalSheetImages,
  FiscalSheetLogo,
} from './fiscal-sheet/FiscalSheetPdf'
export { FISCAL_SHEET_COLUMNS } from './fiscal-sheet/FiscalSheet.types'
export type {
  FiscalSheet,
  FiscalSheetField,
  FiscalSheetRow,
  FiscalSheetSection,
} from './fiscal-sheet/FiscalSheet.types'
export { buildQrCodeUrl } from './sefaz/SefazQrCode'
export { verifyQrCode, parseQrCodeUrl, computeQrCodeHash } from './sefaz/SefazQrCodeVerifier'
export type {
  VerifyQrCodeParams,
  VerifyQrCodeResult,
  QrCodeParts,
  QrCodeCheck,
  ComputeQrCodeHashParams,
} from './sefaz/SefazQrCodeVerifier'
export { isChaveDvValid } from './sefaz/SefazChave'
export {
  CHAVE_PATTERN,
  CNPJ_PATTERN,
  calcularDvChave,
  calcularDvCnpj,
  charValue,
  formatCnpjForDisplay,
  isCnpjValid,
  normalizeTaxId,
} from './sefaz/SefazTaxId'
export { resolveErrorHint, SEFAZ_CSTAT_HINT } from './sefaz/SefazCstatHints'
export { consultarNfe, cartaCorrecao, inutilizar } from './sefaz/SefazDocumentOps'
export type { ConsultaResult } from './sefaz/SefazSoapClient'
export { validateCertificate } from './sefaz/CertificateValidator'
export type { CertificateValidation } from './sefaz/CertificateValidator'
export { evictCertificate } from './sefaz/SefazXmlSigner'

export { SefazNfceProvider } from './providers/SefazNfceProvider'
export { SefazNfeProvider } from './providers/SefazNfeProvider'
export { SatProvider } from './providers/SatProvider'
export { NfseProvider } from './providers/NfseProvider'
export { NotaRpNfseProvider } from './providers/NotaRpNfseProvider'
export { NfseNacionalProvider } from './providers/NfseNacionalProvider'
export type {
  NfseNacionalConsultResult,
  NfseNacionalTransport,
  NfseNacionalProviderOptions,
} from './providers/NfseNacionalProvider'
export {
  buildDps as buildNfseNacionalDps,
  resolveNfseNacionalLayout,
  type NfseNacionalLayout,
} from './nfse-nacional/NfseNacionalDpsBuilder'
export { buildCancelEvent as buildNfseNacionalCancelEvent } from './nfse-nacional/NfseNacionalEventBuilder'
export { loadNfseNacionalCertificate, signNfseNacionalXml } from './nfse-nacional/NfseNacionalSigner'
export { deriveNfseNacionalDpsNumber, isAmbiguousNfseNacionalFailure } from './nfse-nacional/NfseNacionalOutcome'
export {
  NFSE_NACIONAL_ACCESS_KEY_PATTERN,
  NFSE_NACIONAL_BASE_URL,
  NFSE_NACIONAL_DPS_ALREADY_ISSUED_CODE,
} from './nfse-nacional/NfseNacionalConstants'
export { SefazCteProvider } from './providers/SefazCteProvider'
export { SefazMdfeProvider } from './providers/SefazMdfeProvider'
export { NfeDistribuicaoProvider, consultarCnpj, importarNfeXml } from './providers/NfeDistribuicaoProvider'
export type { CnpjInfo } from './providers/NfeDistribuicaoProvider'
export { createFiscalProvider } from './FiscalProviderFactory'

export { FiscalError, FiscalConnectionError, FiscalRejectionError, FiscalTimeoutError } from './errors/FiscalError'
export { CORRECTION_LETTER_XML_ERROR_CODE, CorrectionLetterXmlError } from './errors/CorrectionLetterXml.error'
export { NFE_XML_IMPORT_ERROR_CODE, NfeXmlImportError, type NfeXmlImportErrorCode } from './errors/NfeXmlImport.error'
export {
  NFSE_NACIONAL_CONSULTA_PUBLICA_URL,
  NFSE_NACIONAL_DANFSE_HOMOLOGATION_LEGEND,
  NfseDanfseXmlInvalidError,
  parseNfseNacionalXmlForDanfse,
  renderNfseNacionalDanfse,
} from './nfse-nacional/danfse'
export type { DanfseDocument, NfseNacionalDanfsePdf, RenderNfseNacionalDanfseInput } from './nfse-nacional/danfse'
