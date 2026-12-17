/** O que a folha do DANFSe imprime, lido do XML autorizado — valores sempre em texto decimal. */
export type DanfseRate = { readonly amount: string; readonly effectiveRate: string; readonly rate: string }

export type DanfseDocument = {
  readonly accessKey: string
  readonly amounts: {
    /** Carga tributária aproximada do Simples Nacional (`pTotTribSN`), em %. */
    readonly approximateTaxRate: string
    readonly calculationBase: string
    readonly issqn: string
    readonly issqnRate: string
    readonly net: string
    readonly service: string
  }
  readonly competence: string
  readonly dps: { readonly issuedAt: string; readonly number: string; readonly series: string }
  readonly emitter: {
    readonly address: string
    readonly contact: string
    readonly municipalRegistration: string
    readonly name: string
    /** Regime do Simples Nacional na competência, já por extenso. */
    readonly regime: string
    readonly taxId: string
  }
  /** `homologation` é a produção restrita do Sistema Nacional (`tpAmb` 2): sem valor fiscal. */
  readonly environment: 'homologation' | 'production'
  /** Grupo IBS/CBS, só quando o XML autorizado o traz. */
  readonly ibscbs?: {
    readonly calculationBase: string
    readonly cbs: DanfseRate
    readonly classification: string
    readonly cst: string
    readonly ibsMunicipal: DanfseRate
    readonly ibsState: DanfseRate
    readonly operationIndicator: string
  }
  readonly issuedAt: string
  readonly municipality: string
  readonly nationalNumber: string
  readonly number: string
  readonly service: {
    readonly description: string
    readonly incidenceMunicipality: string
    readonly municipality: string
    readonly nationalTaxationCode: string
    readonly nationalTaxationName: string
    readonly nbs: string
    readonly specialRegime: string
    readonly taxationType: string
    readonly withheld: boolean
  }
  /** Prestador do Simples Nacional: o XML não traz base de cálculo, alíquota nem ISS separados. */
  readonly simplesNational: boolean
  readonly taker: {
    /** Vazio quando a DPS não traz `<end>`: o XML só tem o código do município (cMun), nunca o nome nem a UF. */
    readonly address: { readonly cityIbgeCode: string; readonly line: string; readonly postalCode: string }
    readonly name: string
    readonly taxId: string
  }
}

export class NfseDanfseXmlInvalidError extends Error {
  public constructor(detail: string) {
    super(`NFSE_DANFSE_XML_INVALID: ${detail}`)
    this.name = 'NfseDanfseXmlInvalidError'
  }
}
