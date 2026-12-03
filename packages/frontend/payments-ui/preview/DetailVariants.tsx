import { ChargeDetail, DeskRecordForm, type Charge } from '../src'

const VARIANTS = [
  ['ch-2', 'Paga, com estornos em todos os estados (ações e teto)'],
  ['ch-1', 'Pendente, Pix (QR e copia e cola) + registro de balcão'],
  ['ch-9', 'Pendente, link de cartão'],
  ['ch-3', 'Falhou (vencida), boleto'],
  ['ch-4', 'Pré-autorizada, balcão'],
  ['ch-5', 'Estornada'],
  ['ch-6', 'Contestada'],
] as const

export function DetailVariants({ charges }: { readonly charges: readonly Charge[] }) {
  const boleto = charges.find((charge) => charge.kind === 'boleto' && charge.status === 'pending')
  return (
    <section id="detail" className="preview-block">
      <h2>ChargeDetail — uma cobrança por situação</h2>
      {VARIANTS.map(([id, title]) => (
        <div key={id} className="preview-block">
          <h2>{title}</h2>
          <div className="preview-surface">
            <ChargeDetail chargeId={id} />
          </div>
        </div>
      ))}
      {boleto ? (
        <div className="preview-block">
          <h2>Boleto pendente: {boleto.id}</h2>
          <div className="preview-surface">
            <ChargeDetail chargeId={boleto.id} />
          </div>
        </div>
      ) : null}
      <div className="preview-block apy-root">
        <h2>DeskRecordForm isolado</h2>
        <div className="preview-surface">
          <DeskRecordForm
            charge={{ reference: 'order:1001', purpose: 'deposit', amountCents: 5_000 }}
            onRecorded={() => undefined}
          />
        </div>
      </div>
    </section>
  )
}
