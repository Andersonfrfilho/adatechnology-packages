import { useMemo, useState } from 'react'

import { PaymentsProvider } from '../src'
import type { PaymentsLocale } from '../src'
import { createFakePaymentsApi } from '../src/fixtures/fakePaymentsApi'
import { FIXTURE_ACTOR, FIXTURE_CHARGES, FIXTURE_REFUNDS, FIXTURE_NOW } from '../src/fixtures/paymentFixtures'
import { DetailVariants } from './DetailVariants'
import { PayerVariants } from './PayerVariants'
import { ProviderVariants } from './ProviderVariants'
import { ChargesBlock, WebhooksBlock } from './ListBlocks'

const NAV = [
  ['charges', 'Cobranças'],
  ['detail', 'Detalhe'],
  ['webhooks', 'Avisos'],
  ['payer', 'Quem paga'],
  ['provider', 'Conexão'],
] as const

const LABELS = {
  reference: (reference: string) => `Pedido ${reference.split(':')[1] ?? reference}`,
  purpose: (purpose: string) => (purpose === 'deposit' ? 'Sinal' : 'Saldo'),
  provider: (providerId: string) => (providerId === 'manual' ? 'Balcão (manual)' : 'Provedor Exemplo'),
  actor: (actorId: string) => (actorId === FIXTURE_ACTOR ? 'Ana (você)' : actorId === 'user-bruno' ? 'Bruno' : actorId),
}

export function PreviewApp() {
  const [locale, setLocale] = useState<PaymentsLocale>('pt-BR')
  const [theme, setTheme] = useState('padrao')
  const [actorId, setActorId] = useState<string>(FIXTURE_ACTOR)
  const api = useMemo(
    () =>
      createFakePaymentsApi({
        delayMs: 200,
        failingIds: ['ch-1', 'ch-7', 'wh-2'],
        refundsByCharge: { 'ch-2': FIXTURE_REFUNDS },
      }),
    [],
  )
  // O relógio da prévia fica ancorado nas fixtures, para o prazo do Pix ser sempre o mesmo.
  const now = useMemo(() => {
    const offset = Date.now() - Date.parse(FIXTURE_NOW)
    return () => new Date(Date.now() - offset)
  }, [])

  return (
    <div data-theme={theme}>
      <header className="preview-bar">
        <strong>payments-ui</strong>
        <nav aria-label="Seções">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
        <label>
          Idioma
          <select value={locale} onChange={(event) => setLocale(event.target.value as PaymentsLocale)}>
            <option value="pt-BR">pt-BR</option>
            <option value="en">en</option>
          </select>
        </label>
        <label>
          Tema
          <select value={theme} onChange={(event) => setTheme(event.target.value)}>
            <option value="padrao">Padrão</option>
            <option value="verde">Verde</option>
            <option value="escuro">Escuro</option>
          </select>
        </label>
        <label>
          Quem está logado
          <select value={actorId} onChange={(event) => setActorId(event.target.value)}>
            <option value={FIXTURE_ACTOR}>Ana (propôs rf-1)</option>
            <option value="user-bruno">Bruno (propôs rf-2)</option>
            <option value="">Ninguém</option>
          </select>
        </label>
      </header>
      <PaymentsProvider
        adminApi={api}
        locale={locale}
        actorId={actorId}
        labels={LABELS}
        now={now}
        timeZone="America/Sao_Paulo"
      >
        <main>
          <ChargesBlock />
          <DetailVariants charges={FIXTURE_CHARGES} />
          <WebhooksBlock />
          <PayerVariants />
          <ProviderVariants />
        </main>
      </PaymentsProvider>
    </div>
  )
}
