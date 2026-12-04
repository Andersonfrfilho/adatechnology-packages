# @adatechnology/web-chat-widget

Chat de site como **Web Component nativo**. Sem React, sem framework, sem CSS global: o elemento
monta em shadow DOM fechado e não vaza estilo para a página do host — que é o requisito real quando
o widget vai enxertado numa landing que não é nossa.

```bash
pnpm add @adatechnology/web-chat-widget
```

```ts
import { API_BASE_ATTRIBUTE, WIDGET_TAG_NAME } from '@adatechnology/web-chat-widget';

const widget = document.createElement(WIDGET_TAG_NAME);
widget.setAttribute(API_BASE_ATTRIBUTE, environment.apiBaseUrl);
document.body.append(widget);
```

Importar o pacote já registra o elemento (`registerAdaChatWidget()` roda no import e é idempotente,
para HMR e duplo carregamento não derrubarem a página). O atributo de base da API é obrigatório: a
origem muda por ambiente e o servidor confere o `Origin`, então domínio chutado no código vira erro
de CORS silencioso em produção.

## O que ele faz

- Bolhas agrupadas por janela de tempo, com rabinho, divisor de data, horário e recibo de entrega
- Marcação `*negrito*` / `_itálico_` renderizada por `createElement`, **nunca** `innerHTML` — o texto
  vem do editor de fluxo, que é entrada de usuário
- Botões de resposta rápida a partir das opções do nó corrente
- `autocomplete` / `inputMode` do campo de texto guiados pelo `answerKind` que a API carimba
- Nota de voz por `MediaRecorder`, transcrita no servidor
- Tema claro/escuro pelo sistema, `prefers-reduced-motion` respeitado, mascote embutido em SVG

## Capacidade por ausência

O microfone só aparece quando o navegador suporta `MediaRecorder` **e** a rota de áudio responde.
Não há flag `hasAudio`: ausência de capacidade é ausência de affordance.

## O contrato HTTP que o host precisa servir

Este pacote é **só a metade do cliente**. Ele fala com quatro rotas, e o produto que o consome
precisa servi-las (hoje elas vivem no `api-ada`; quando houver segundo consumidor de backend, viram
um `web-chat-module`):

| Rota | O que faz |
|---|---|
| `POST /v1/widget/sessions` | Abre a conversa; devolve `{ data: { sessionId } }` |
| `GET /v1/widget/sessions/:id/messages?limit=` | Transcript; o último balão do bot carrega `payload.options` e `payload.answerKind` |
| `POST /v1/widget/sessions/:id/messages` | Fala do visitante (`{ text }`); devolve `{ data: { outcome } }` |
| `POST /v1/widget/sessions/:id/audio` | Nota de voz em multipart, campo `audio` |
| `GET /v1/widget/sessions/:id/events` | SSE; só avisa que mudou, quem lê é o transcript |

Sucesso responde `{ data }`; erro responde `{ error: { code, message } }`. O widget escolhe a frase
de falha pelo `code` — `CHANNEL_WIDGET_AUDIO_BUSY` e `RATE_LIMITED` pedem espera (com o header
`Retry-After`), `CHANNEL_WIDGET_AUDIO_UNAVAILABLE` e `..._FAILED` convidam a escrever,
`..._NOT_UNDERSTOOD` pede que repita. Status HTTP é só a rede para resposta de proxy sem corpo nosso.

## Personalização (todos os atributos são opcionais)

Sem nenhum deles o widget fica como sempre foi: português, mascote e textos da Ada Technology.
Os atributos são lidos quando o elemento entra na página.

| Atributo | O que faz |
|---|---|
| `locale` | Idioma da interface: `pt-BR` (padrão), `en`, `es` ou `zh-CN`. Valor desconhecido cai em `pt-BR`. Vale para status, "hoje/ontem", datas, rótulos e notificação |
| `header-title` | Título do cabeçalho (e do painel para leitores de tela). Também é o título da notificação do navegador |
| `subtitle` | Subtítulo do cabeçalho (ex.: "online agora") |
| `launcher-label` | Texto e rótulo acessível do botão que abre o chat |
| `avatar-src` | URL de imagem no lugar do mascote (launcher, cabeçalho e bolhas do bot). Só `http(s)` ou caminho relativo do mesmo site; qualquer outra coisa é ignorada e o mascote fica |
| `session-id` | Usa essa conversa em vez de criar uma com `POST /sessions` (o host já abriu a do usuário logado). Não é trocada pelo valor do `sessionStorage` e, se abrir falhar, o widget **não** cria outra |
| `theme` | `light` ou `dark`; sem ele segue o sistema do visitante |

Nas mensagens, URLs `https://…` viram links (`target="_blank"`, `rel="noopener noreferrer"`),
montados por `createElement`; `http://` e outros esquemas continuam texto.

```html
<ada-chat-widget
  api-base="https://api.minhaempresa.com"
  locale="en"
  header-title="Acme Support"
  subtitle="We reply in minutes"
  launcher-label="Talk to Acme"
  avatar-src="https://cdn.minhaempresa.com/chat-logo.png"
  session-id="a1b2c3"
  style="--ada-blue: #e11d48; --ada-cyan: #f59e0b"
></ada-chat-widget>
```

### Cores e formato (CSS custom properties)

Declaradas em `:host`; o host sobrescreve no próprio elemento (`style` ou regra de CSS para
`ada-chat-widget`), sem tocar no shadow DOM.

| Propriedade | Para quê |
|---|---|
| `--ada-navy` | Cor escura da marca (cabeçalho, mascote) |
| `--ada-blue` | Cor principal (launcher, botões) |
| `--ada-cyan` | Cor de destaque (acento do mascote) |
| `--ada-surface` | Fundo do painel e do campo de texto |
| `--ada-bg` | Fundo da área de conversa |
| `--ada-bubble-bot` | Fundo da bolha do bot |
| `--ada-bubble-visitor` | Fundo da bolha do visitante |
| `--ada-text` | Cor do texto |
| `--ada-muted` | Texto secundário (horário, subtítulo) |
| `--ada-danger` | Mensagens de erro |
| `--ada-border` | Bordas e divisores |
| `--ada-radius` | Raio dos cantos |
| `--ada-touch` | Altura mínima de alvos de toque |
| `--ada-font` | Família de fonte |

Estilo do documento vence o `:host` do shadow DOM, então o valor do host vale também no tema escuro.
