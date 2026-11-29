/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { LinkIcon } from '@adatechnology/link-hub-contracts'

export type LinkHubPanelLabels = {
  readonly title: string
  readonly description: string
  readonly add: string
  readonly empty: string
  readonly loading: string
  readonly loadError: string
  readonly retry: string
  readonly edit: string
  readonly remove: string
  readonly moveUp: string
  readonly moveDown: string
  readonly dragHandle: string
  readonly enabled: string
  readonly disabled: string
  readonly highlighted: string
  readonly clicksTotal: (count: number) => string
  readonly clicksRecent: (count: number) => string
  readonly editorCreateTitle: string
  readonly editorEditTitle: string
  readonly fieldTitle: string
  readonly fieldSubtitle: string
  readonly fieldSubtitleHint: string
  readonly fieldUrl: string
  readonly fieldUrlHint: string
  readonly fieldIcon: string
  readonly fieldHighlight: string
  readonly fieldHighlightHint: string
  readonly fieldEnabled: string
  readonly translationsTitle: string
  readonly translationsHint: string
  readonly save: string
  readonly cancel: string
  readonly saving: string
  readonly confirmRemoveTitle: string
  readonly confirmRemoveText: (title: string) => string
  readonly saved: string
  readonly removed: string
  readonly reordered: string
  readonly failed: string
  readonly invalidUrl: string
  readonly required: string
  readonly previewTitle: string
  readonly close: string
  readonly icons: Readonly<Record<LinkIcon, string>>
}

export const linkHubPanelLabelsPtBr: LinkHubPanelLabels = {
  title: 'Página de links',
  description:
    'Os botões da página que vai na bio do Instagram. Arraste para mudar a ordem; o que estiver desligado não aparece.',
  add: 'Adicionar link',
  empty: 'Nenhum link ainda. Adicione o primeiro.',
  loading: 'Carregando links…',
  loadError: 'Não foi possível carregar os links.',
  retry: 'Tentar de novo',
  edit: 'Editar',
  remove: 'Excluir',
  moveUp: 'Subir',
  moveDown: 'Descer',
  dragHandle: 'Arrastar para mudar a ordem',
  enabled: 'Ligado',
  disabled: 'Desligado',
  highlighted: 'Destaque',
  clicksTotal: (count) => `${count.toLocaleString('pt-BR')} ${count === 1 ? 'clique' : 'cliques'} no total`,
  clicksRecent: (count) => `${count.toLocaleString('pt-BR')} nos últimos 30 dias`,
  editorCreateTitle: 'Novo link',
  editorEditTitle: 'Editar link',
  fieldTitle: 'Texto do botão',
  fieldSubtitle: 'Linha de apoio',
  fieldSubtitleHint: 'Opcional. Aparece menor, embaixo do texto.',
  fieldUrl: 'Endereço',
  fieldUrlHint: 'https://…, mailto:, tel: ou um caminho do site, como /cardapio.',
  fieldIcon: 'Ícone',
  fieldHighlight: 'Botão em destaque',
  fieldHighlightHint: 'Preenchido com a cor principal, para o link mais importante.',
  fieldEnabled: 'Mostrar na página',
  translationsTitle: 'Traduções',
  translationsHint: 'Em branco, o visitante vê o texto em português.',
  save: 'Salvar',
  cancel: 'Cancelar',
  saving: 'Salvando…',
  confirmRemoveTitle: 'Excluir link?',
  confirmRemoveText: (title) =>
    `"${title}" sai da página e a contagem de cliques dele é apagada. Para só esconder, desligue o link.`,
  saved: 'Link salvo.',
  removed: 'Link excluído.',
  reordered: 'Ordem salva.',
  failed: 'Não foi possível salvar. Tente de novo.',
  invalidUrl: 'Use https://…, mailto:, tel: ou um caminho que comece com /.',
  required: 'Preencha este campo.',
  previewTitle: 'Prévia no celular',
  close: 'Fechar aviso',
  icons: {
    whatsapp: 'WhatsApp',
    instagram: 'Instagram',
    facebook: 'Facebook',
    tiktok: 'TikTok',
    youtube: 'YouTube',
    x: 'X',
    airbnb: 'Airbnb',
    booking: 'Booking.com',
    'google-maps': 'Google Maps',
    tripadvisor: 'Tripadvisor',
    website: 'Site',
    calendar: 'Agenda',
    lodging: 'Hospedagem',
    restaurant: 'Restaurante',
    menu: 'Cardápio',
    event: 'Eventos',
    map: 'Localização',
    phone: 'Telefone',
    email: 'E-mail',
    message: 'Mensagem',
    star: 'Avaliação',
    gift: 'Presente',
    ticket: 'Ingresso',
    camera: 'Fotos',
    news: 'Novidades',
    link: 'Link',
  },
}

export const linkHubPanelLabelsEn: LinkHubPanelLabels = {
  ...linkHubPanelLabelsPtBr,
  title: 'Links page',
  description:
    'The buttons of the page that goes in the Instagram bio. Drag to reorder; switched-off links are hidden.',
  add: 'Add link',
  empty: 'No links yet. Add the first one.',
  loading: 'Loading links…',
  loadError: 'Could not load the links.',
  retry: 'Try again',
  edit: 'Edit',
  remove: 'Delete',
  moveUp: 'Move up',
  moveDown: 'Move down',
  dragHandle: 'Drag to reorder',
  enabled: 'On',
  disabled: 'Off',
  highlighted: 'Highlight',
  clicksTotal: (count) => `${count.toLocaleString('en')} ${count === 1 ? 'click' : 'clicks'} in total`,
  clicksRecent: (count) => `${count.toLocaleString('en')} in the last 30 days`,
  editorCreateTitle: 'New link',
  editorEditTitle: 'Edit link',
  fieldTitle: 'Button text',
  fieldSubtitle: 'Supporting line',
  fieldSubtitleHint: 'Optional. Shown smaller, below the text.',
  fieldUrl: 'Address',
  fieldUrlHint: 'https://…, mailto:, tel: or a site path such as /menu.',
  fieldIcon: 'Icon',
  fieldHighlight: 'Highlighted button',
  fieldHighlightHint: 'Filled with the main color, for the most important link.',
  fieldEnabled: 'Show on the page',
  translationsTitle: 'Translations',
  translationsHint: 'Left blank, visitors see the base text.',
  save: 'Save',
  cancel: 'Cancel',
  saving: 'Saving…',
  confirmRemoveTitle: 'Delete link?',
  confirmRemoveText: (title) =>
    `"${title}" leaves the page and its click count is erased. To just hide it, switch it off.`,
  saved: 'Link saved.',
  removed: 'Link deleted.',
  reordered: 'Order saved.',
  failed: 'Could not save. Try again.',
  invalidUrl: 'Use https://…, mailto:, tel: or a path starting with /.',
  required: 'Fill in this field.',
  previewTitle: 'Phone preview',
  close: 'Dismiss',
  icons: {
    ...linkHubPanelLabelsPtBr.icons,
    website: 'Website',
    calendar: 'Calendar',
    lodging: 'Lodging',
    menu: 'Menu',
    event: 'Events',
    map: 'Location',
    phone: 'Phone',
    email: 'E-mail',
    message: 'Message',
    star: 'Review',
    gift: 'Gift',
    ticket: 'Ticket',
    camera: 'Photos',
    news: 'News',
  },
}
