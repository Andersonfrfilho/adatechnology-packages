import { useState } from 'react'

import { ChargeDetail, ChargesTable, WebhookEventsPanel } from '../src'

export function ChargesBlock() {
  const [openId, setOpenId] = useState<string>()
  return (
    <section id="charges" className="preview-block">
      <h2>ChargesTable — dados: 26 cobranças, falham no reenvio: ch-1 e ch-7</h2>
      <div className="preview-surface">
        {openId ? (
          <ChargeDetail chargeId={openId} onBack={() => setOpenId(undefined)} />
        ) : (
          <ChargesTable onOpen={(charge) => setOpenId(charge.id)} />
        )}
      </div>
    </section>
  )
}

export function WebhooksBlock() {
  return (
    <section id="webhooks" className="preview-block">
      <h2>WebhookEventsPanel — falham no reprocesso: wh-2</h2>
      <div className="preview-surface">
        <WebhookEventsPanel />
      </div>
    </section>
  )
}
