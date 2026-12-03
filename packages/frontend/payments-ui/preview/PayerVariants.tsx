import { PayerPaymentCard } from '../src'
import { FIXTURE_NOW, FIXTURE_PIX_CODE, FIXTURE_QR_BASE64 } from '../src/fixtures/paymentFixtures'

const pix = { copyPaste: FIXTURE_PIX_CODE, qrCodeBase64: FIXTURE_QR_BASE64, ticketUrl: null }
const boleto = {
  url: 'https://pagamentos.exemplo/boleto/1.pdf',
  identificationField: '23793.38128 60000.000003 00000.000408 1 98760000005000',
  barCode: null,
}
const IN_ONE_HOUR = new Date(Date.parse(FIXTURE_NOW) + 3_600_000 + 14 * 60_000).toISOString()

export function PayerVariants() {
  return (
    <section id="payer" className="preview-block">
      <h2>PayerPaymentCard — pendente (Pix, cartão, boleto), pago e vencido</h2>
      <div className="preview-row">
        <PayerPaymentCard
          amountCents={5_000}
          description="Sinal da reserva"
          status="pending"
          expiresAt={IN_ONE_HOUR}
          pix={pix}
          paymentUrl="https://pagamentos.exemplo/link/abc"
          boleto={boleto}
        />
        <PayerPaymentCard
          amountCents={12_990}
          description="Saldo do pedido"
          status="pending"
          expiresAt={IN_ONE_HOUR}
          paymentUrl="https://pagamentos.exemplo/link/abc"
        />
        <PayerPaymentCard amountCents={5_000} description="Sinal da reserva" status="approved" expiresAt={null} />
        <PayerPaymentCard
          amountCents={5_000}
          description="Sinal da reserva"
          status="expired"
          expiresAt="2026-11-30T12:00:00.000Z"
        />
      </div>
    </section>
  )
}
