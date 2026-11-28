import * as forge from 'node-forge'
import { SignedXml } from 'xml-crypto'
import { FiscalError } from '../errors/FiscalError'

export type NfseNacionalCertificate = {
  readonly privateKeyPem: string
  /** Certificado folha (o que casa com a chave privada), em PEM. */
  readonly certificatePem: string
  readonly commonName: string
  readonly validFrom: Date
  readonly validTo: Date
}

/** Abre o PFX e escolhe o certificado folha pela chave pública — a ordem dos bags não é garantida. */
export function loadNfseNacionalCertificate(pfxBase64: string, password: string): NfseNacionalCertificate {
  try {
    const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(pfxBase64)), false, password)
    const keyBag =
      p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0] ??
      p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag]?.[0]
    const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
    const key = keyBag?.key
    if (key === undefined || certBags.length === 0) throw new Error('chave privada ou certificado ausentes no PFX')
    const privateKey = key as forge.pki.rsa.PrivateKey
    const publicKeyPem = forge.pki.publicKeyToPem(forge.pki.setRsaPublicKey(privateKey.n, privateKey.e))
    const leaf =
      certBags.find((bag) => bag.cert !== undefined && forge.pki.publicKeyToPem(bag.cert.publicKey) === publicKeyPem)
        ?.cert ?? certBags[0]?.cert
    if (leaf === undefined) throw new Error('certificado folha não encontrado')
    return {
      privateKeyPem: forge.pki.privateKeyToPem(privateKey),
      certificatePem: forge.pki.certificateToPem(leaf),
      commonName: String(leaf.subject.getField('CN')?.value ?? ''),
      validFrom: leaf.validity.notBefore,
      validTo: leaf.validity.notAfter,
    }
  } catch (error) {
    throw new FiscalError(
      `Falha ao carregar o certificado A1: ${error instanceof Error ? error.message : 'erro desconhecido'}`,
      'CERT_LOAD_ERROR',
      error instanceof Error ? error.message : 'unknown',
      null,
    )
  }
}

const C14N = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315'

/**
 * Assina o elemento `referenceTag` (pelo `Id`) com RSA-SHA256, enveloped, e põe a `Signature` logo
 * depois dele — a posição que o XSD da DPS e do pedido de evento esperam.
 */
export function signNfseNacionalXml(
  xml: string,
  referenceTag: 'infDPS' | 'infPedReg',
  certificate: NfseNacionalCertificate,
): string {
  const signer = new SignedXml({
    privateKey: certificate.privateKeyPem,
    publicCert: certificate.certificatePem,
    canonicalizationAlgorithm: C14N,
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
  })
  signer.addReference({
    xpath: `//*[local-name(.)='${referenceTag}']`,
    transforms: ['http://www.w3.org/2000/09/xmldsig#enveloped-signature', C14N],
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
  })
  signer.computeSignature(xml, { location: { reference: `//*[local-name(.)='${referenceTag}']`, action: 'after' } })
  return signer.getSignedXml()
}
