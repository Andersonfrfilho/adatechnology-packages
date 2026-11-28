import * as forge from 'node-forge'

/** PFX auto-assinado de teste, com o CNPJ no CN como o A1 ICP-Brasil (`RAZAO:CNPJ`). */
export function createTestPfx(input: {
  readonly cnpj: string
  readonly password: string
  readonly validDays?: number
}) {
  const keys = forge.pki.rsa.generateKeyPair(2048)
  const cert = forge.pki.createCertificate()
  cert.publicKey = keys.publicKey
  cert.serialNumber = '01'
  cert.validity.notBefore = new Date(Date.now() - 86_400_000)
  cert.validity.notAfter = new Date(Date.now() + (input.validDays ?? 30) * 86_400_000)
  const attrs = [{ name: 'commonName', value: `EMPRESA TESTE LTDA:${input.cnpj}` }]
  cert.setSubject(attrs)
  cert.setIssuer(attrs)
  cert.sign(keys.privateKey, forge.md.sha256.create())
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], input.password)
  return {
    certificadoBase64: forge.util.encode64(forge.asn1.toDer(p12).getBytes()),
    certificadoSenha: input.password,
  }
}
