/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * NF-e de exemplo (dados fictícios) para os testes.
 */

const KEY = '35261112345678000190550010000012341000123456'

export const SAMPLE_NFE = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe${KEY}" versao="4.00">
      <ide><mod>55</mod><serie>1</serie><nNF>1234</nNF><dhEmi>2026-11-27T10:15:00-03:00</dhEmi></ide>
      <emit><CNPJ>12345678000190</CNPJ><xNome>Moinho Bom Grão &amp; Cia LTDA</xNome><xFant>Moinho</xFant></emit>
      <dest><CNPJ>98765432000110</CNPJ></dest>
      <det nItem="1">
        <prod>
          <cProd>F25</cProd><cEAN>SEM GTIN</cEAN><xProd>FARINHA TRIGO 25KG</xProd><NCM>11010010</NCM><CFOP>5102</CFOP>
          <uCom>SC</uCom><qCom>2.0000</qCom><vUnCom>80.0000000000</vUnCom><vProd>160.00</vProd><vFrete>5.00</vFrete>
          <rastro><nLote>L77</nLote><qLote>2.000</qLote><dFab>2026-11-01</dFab><dVal>2027-05-01</dVal></rastro>
        </prod>
      </det>
      <det nItem="2">
        <prod>
          <cProd>OV30</cProd><cEAN>7891234567895</cEAN><xProd>OVOS BRANCOS BANDEJA 30</xProd>
          <uCom>bj</uCom><qCom>3</qCom><vUnCom>18.33333</vUnCom><vProd>55.00</vProd><vDesc>1.00</vDesc>
        </prod>
      </det>
      <total><ICMSTot><vProd>215.00</vProd><vFrete>5.00</vFrete><vDesc>1.00</vDesc><vOutro>0.00</vOutro><vNF>219.00</vNF></ICMSTot></total>
      <cobr><dup><nDup>001</nDup><dVenc>2026-12-27</dVenc><vDup>109.50</vDup></dup><dup><nDup>002</nDup><dVenc>2027-01-26</dVenc><vDup>109.50</vDup></dup></cobr>
    </infNFe>
  </NFe>
  <protNFe><infProt><chNFe>${KEY}</chNFe></infProt></protNFe>
</nfeProc>`
