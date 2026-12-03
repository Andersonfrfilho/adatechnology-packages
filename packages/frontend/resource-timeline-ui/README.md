# @adatechnology/resource-timeline-ui

Grade de **recursos (linhas) x dias (colunas)** com barras para reservas e bloqueios. O pacote não faz `fetch` e não
conhece o domínio: o host passa recursos, itens, status e marcadores de dia. Genérico (hospedagem, salas, equipamentos,
veículos).

## Instalação

```bash
bun add @adatechnology/resource-timeline-ui
```

```ts
import '@adatechnology/resource-timeline-ui/styles.css'
```

## Uso

```tsx
<ResourceTimeline
  resources={[{ id: 'a', label: 'Unidade A', group: 'Bloco 1' }]}
  items={[
    {
      id: '1',
      resourceId: 'a',
      start: '2026-12-05',
      end: '2026-12-08', // exclusivo: ocupa as noites 5, 6 e 7
      status: 'pending',
      label: 'Reserva 1001',
      isTentative: true,
      countdownUntil: '2026-12-05T18:30:00Z', // mostra "expira em HH:MM:SS"
    },
  ]}
  statuses={[{ key: 'pending', label: 'Pré-reserva' }]}
  dayMarkers={[{ date: '2026-12-25', kind: 'holiday', label: 'Natal' }]}
  onItemClick={(item) => open(item.id)}
  onCellClick={(resourceId, date) => create(resourceId, date)}
  onRangeChange={(range, view) => load(range.start, range.end)}
/>
```

- **Datas** são só-data (`YYYY-MM-DD`), sem fuso e sem horário de verão; `end` é exclusivo. Item com `end <= start`
  ocupa um dia. `timeZone` (IANA) só decide o "hoje"; `now` é injetável (testes e prévia).
- **Período:** `defaultView` (`month` | `week`), `defaultAnchor` (qualquer dia do período), `weekStartsOn` (`1` padrão).
  `onRangeChange` avisa o período visível (`end` exclusivo) uma vez ao montar (período inicial) e a cada navegação,
  para o host buscar os itens. `defaultAnchor` inválido cai para hoje.
- **Itens** são botões com nome acessível (rótulo, datas, situação, "provisório") e dica no mouse, no foco e no toque
  (`tooltip` troca o texto). Itens sobrepostos no mesmo recurso ficam em faixas separadas.
- **Células:** com `onCellClick`, cada dia vira um botão (um só ponto de tabulação). Teclado na grade: setas movem o foco
  (←/→ dia, ↑/↓ recurso), **Home**/**End** vão ao primeiro e ao último dia da linha, **PageUp**/**PageDown** trocam para o
  período anterior/seguinte (o mesmo que os botões da barra, inclusive `onRangeChange`) e o foco continua no mesmo recurso e dia.
- **Celular (< 640 px):** lista por dia (dia da semana, marcadores) com um cartão por item e pílulas. Só a grade
  **ou** a lista fica no DOM (decidido por `matchMedia`; no servidor, a grade).
- **Datas inválidas:** item com `start`/`end` inexistente (`2026-02-30`, texto) é ignorado na grade e na lista, sem erro
  e sem aviso; o contador de um `countdownUntil` ilegível aparece como expirado.
- **Rolagem:** só a grade rola na horizontal; coluna de recursos e cabeçalho ficam fixos.

## Tema e cores de status

O pacote não tem cor própria. Defina as variáveis no escopo do host:

```css
:root {
  --rtl-surface: var(--surface);
  --rtl-text: var(--text);
  --rtl-muted: var(--muted);
  --rtl-accent: var(--accent);
  --rtl-on-accent: var(--on-accent);
  --rtl-border: var(--border);
}
.rtl-status--confirmed {
  --rtl-status-color: var(--success);
}
.rtl-status--pending {
  --rtl-status-color: var(--warning);
}
.rtl-marker--holiday {
  --rtl-marker-color: var(--info);
}
```

Cada status vira uma classe `rtl-status--<key>` (ou a de `statuses[].className`), usada nas barras, na legenda e nas
pílulas: fundo suave com a cor do status e texto sempre na cor do tema, então o texto nunca some. Marcadores usam
`rtl-marker--<kind>` com `--rtl-marker-color`. Opcionais: `--rtl-radius-base`, `--rtl-font-body`,
`--rtl-resource-width-base`, `--rtl-lane-height-base`, `--rtl-surface-alt`.

## Buscar itens do período

```tsx
import { ResourceTimeline, todayIsoDate } from '@adatechnology/resource-timeline-ui'

const [items, setItems] = useState<TimelineItem[]>([])

<ResourceTimeline
  resources={resources}
  items={items}
  statuses={statuses}
  // dispara no primeiro render com o período inicial e a cada navegação
  onRangeChange={(range) => fetchItems(range.start, range.end).then(setItems)}
/>

todayIsoDate(new Date(), 'America/Sao_Paulo') // '2026-12-02', para o host montar o mesmo "hoje"
```

## Acessibilidade: limites

- A grade é um `group` rotulado, não um `grid` ARIA: não há navegação de planilha entre barras.
- Com `onCellClick`, as células são um só ponto de tabulação (setas, Home, End, PageUp e PageDown movem o foco), mas **cada barra é um ponto de
  tabulação próprio**; com muitos itens, Tab percorre todas.
- A dica não repete o nome da barra: `aria-describedby` só existe quando `tooltip` traz texto diferente.

## Textos

`locale` (`pt-BR` padrão, `en`) e `messages` para trocar textos pontuais (`today`, `emptyDay`, `itemSummary`...).

## Funções puras

`clipItem`, `assignLanes`, `buildRows`, `buildDayList`, `getVisibleRange`, `listDays`, `addDays`, `diffDays` saem do
pacote para o host reusar a mesma regra (por exemplo, no servidor).

## Prévia

```bash
pnpm --filter @adatechnology/resource-timeline-ui preview
```

Dados fictícios (Unidade A/B/C/D), dois temas, pt-BR/en e uma carga de 50 recursos x 31 dias.

## Navegadores

Safari 14 ou mais novo (o layout de celular usa `MediaQueryList.addEventListener`). Em SSR a grade é o padrão:
no celular, a lista por dia entra logo depois da hidratação.
