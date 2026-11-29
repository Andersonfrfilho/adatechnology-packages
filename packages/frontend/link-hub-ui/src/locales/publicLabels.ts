/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export type LinkHubPublicLabels = {
  readonly listLabel: string
  readonly opensInNewTab: string
  readonly empty: string
}

export const linkHubPublicLabelsPtBr: LinkHubPublicLabels = {
  listLabel: 'Links',
  opensInNewTab: 'abre em nova aba',
  empty: 'Nenhum link por enquanto.',
}

export const linkHubPublicLabelsEn: LinkHubPublicLabels = {
  listLabel: 'Links',
  opensInNewTab: 'opens in a new tab',
  empty: 'No links yet.',
}

export const linkHubPublicLabelsEs: LinkHubPublicLabels = {
  listLabel: 'Enlaces',
  opensInNewTab: 'se abre en una pestaña nueva',
  empty: 'Todavía no hay enlaces.',
}

export const linkHubPublicLabelsZhCn: LinkHubPublicLabels = {
  listLabel: '链接',
  opensInNewTab: '在新标签页中打开',
  empty: '暂无链接。',
}

const BY_LANGUAGE: Readonly<Record<string, LinkHubPublicLabels>> = {
  pt: linkHubPublicLabelsPtBr,
  en: linkHubPublicLabelsEn,
  es: linkHubPublicLabelsEs,
  zh: linkHubPublicLabelsZhCn,
}

/** By language (`en-US` → English); unknown → Portuguese. */
export function linkHubPublicLabelsFor(locale?: string): LinkHubPublicLabels {
  const language = (locale ?? 'pt').toLowerCase().split('-')[0] ?? 'pt'
  return BY_LANGUAGE[language] ?? linkHubPublicLabelsPtBr
}
