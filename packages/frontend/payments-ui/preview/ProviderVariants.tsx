import { ProviderConnectionForm, type ProviderFieldConfig } from '../src'

const FIELDS: readonly ProviderFieldConfig[] = [
  { key: 'accountLabel', label: 'Nome da conta', isRequired: true, hint: 'Só para a equipe se localizar.' },
  { key: 'accessToken', label: 'Chave de acesso', isSecret: true, isRequired: true },
  { key: 'webhookSecret', label: 'Segredo do webhook', isSecret: true, isRequired: true },
]
const wait = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 600))

export function ProviderVariants() {
  return (
    <section id="provider" className="preview-block">
      <h2>ProviderConnectionForm — nova conexão, e conexão já configurada (teste falha se a chave terminar em x)</h2>
      <div className="preview-row">
        <div className="preview-surface">
          <ProviderConnectionForm
            providerName="Provedor Exemplo"
            fields={FIELDS}
            onSave={wait}
            onTest={async (values) => {
              await wait()
              return { isOk: !(values['accessToken'] ?? '').endsWith('x') }
            }}
          />
        </div>
        <div className="preview-surface">
          <ProviderConnectionForm
            providerName="Provedor Exemplo"
            isConnected
            fields={FIELDS.map((field) => (field.isSecret ? { ...field, isConfigured: true } : field))}
            initialValues={{ accountLabel: 'Conta principal' }}
            onSave={wait}
            onTest={async () => {
              await wait()
              return { isOk: true }
            }}
          />
        </div>
      </div>
    </section>
  )
}
