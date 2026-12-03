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
  `onRangeChange` avisa o período visível (`end` exclusivo) a cada navegação, para o host buscar os itens.
- **Itens** são botões com nome acessível (rótulo, datas, situação, "provisório") e dica no mouse, no foco e no toque
  (`tooltip` troca o texto). Itens sobrepostos no mesmo recurso ficam em faixas separadas.
- **Células:** com `onCellClick`, cada dia vira um botão (um só ponto de tabulação; setas movem o foco).
- **Celular (< 640 px):** lista por dia (dia da semana, marcadores) com um cartão por item e pílulas.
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
