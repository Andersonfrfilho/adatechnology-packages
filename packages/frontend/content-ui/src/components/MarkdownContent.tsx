/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Renderiza o AST do `content-contracts` como elementos React — sem `dangerouslySetInnerHTML`.
 * O texto entra como filho de elemento, que o React escapa; as URLs já vêm saneadas do parser.
 */

import {
  createHeadingIdGenerator,
  COMMUNITY_LINK_REL,
  DEFAULT_LINK_REL,
  inlineToPlainText,
  isAbsoluteHttpUrl,
  isProtocolRelativeUrl,
  parseMarkdown,
  resolveHeadingLevel,
  type MarkdownBlock,
  type MarkdownInline,
} from '@adatechnology/content-contracts'
import { useMemo, useState, type ReactNode } from 'react'

import { collectViewerImages } from '../lib/imageGallery'
import { ImageLightbox } from './ImageLightbox'
import { ZoomableImage } from './ZoomableImage'

export type MarkdownContentProps = {
  readonly markdown: string
  /** Com 1, `#` vira `<h2>` — a página do post já tem o `<h1>`. */
  readonly headingLevelOffset?: number
  readonly className?: string
  /** Padrão `noopener noreferrer`. Texto de hóspede usa `COMMUNITY_LINK_REL`. */
  readonly linkRel?: string
  /** Texto de hóspede: link `//host` vira texto puro (só http, https, mailto, tel e caminho relativo valem). */
  readonly shouldBlockProtocolRelativeLinks?: boolean
}

/** Tudo o que muda quando o texto é de um hóspede: espalhe em `MarkdownContent`. */
export const COMMUNITY_MARKDOWN_PROPS = {
  linkRel: COMMUNITY_LINK_REL,
  shouldBlockProtocolRelativeLinks: true,
} as const

type LinkContext = {
  readonly linkRel: string
  readonly shouldBlockProtocolRelativeLinks: boolean
}

type RenderContext = LinkContext & {
  readonly offset: number
  readonly nextHeadingId: (text: string) => string
  readonly nextImageIndex: () => number
  readonly imageCount: number
  readonly onOpenImage: (index: number, trigger: HTMLElement) => void
}

function renderInline(nodes: readonly MarkdownInline[], context: LinkContext): ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.type) {
      case 'text':
        return node.value
      case 'strong':
        return <strong key={index}>{renderInline(node.children, context)}</strong>
      case 'emphasis':
        return <em key={index}>{renderInline(node.children, context)}</em>
      case 'strikethrough':
        return <del key={index}>{renderInline(node.children, context)}</del>
      case 'inlineCode':
        return <code key={index}>{node.value}</code>
      case 'break':
        return <br key={index} />
      case 'image':
        return <img key={index} src={node.src} alt={node.alt} title={node.title} loading="lazy" decoding="async" />
      case 'link':
        if (context.shouldBlockProtocolRelativeLinks && isProtocolRelativeUrl(node.href)) {
          return <span key={index}>{renderInline(node.children, context)}</span>
        }
        return (
          <a
            key={index}
            href={node.href}
            title={node.title}
            rel={context.linkRel}
            {...(isAbsoluteHttpUrl(node.href) ? { target: '_blank' } : {})}
          >
            {renderInline(node.children, context)}
          </a>
        )
    }
  })
}

function renderBlock(block: MarkdownBlock, key: number, context: RenderContext, tight = false): ReactNode {
  switch (block.type) {
    case 'heading': {
      const Tag = `h${resolveHeadingLevel(block.level, context.offset)}` as const
      return (
        <Tag key={key} id={context.nextHeadingId(inlineToPlainText(block.children))}>
          {renderInline(block.children, context)}
        </Tag>
      )
    }
    case 'paragraph':
      return tight ? (
        <span key={key}>{renderInline(block.children, context)}</span>
      ) : (
        <p key={key}>{renderInline(block.children, context)}</p>
      )
    case 'blockquote':
      return (
        <blockquote key={key}>{block.children.map((child, index) => renderBlock(child, index, context))}</blockquote>
      )
    case 'codeBlock':
      return (
        <pre key={key}>
          <code className={block.language ? `language-${block.language}` : undefined}>{block.value}</code>
        </pre>
      )
    case 'thematicBreak':
      return <hr key={key} />
    case 'figure':
      return (
        <figure key={key} className="adc-figure">
          <ZoomableImage
            image={block.image}
            index={context.nextImageIndex()}
            total={context.imageCount}
            onOpen={context.onOpenImage}
          />
          <figcaption>{block.caption}</figcaption>
        </figure>
      )
    case 'gallery':
      return (
        <div key={key} className="adc-gallery" data-count={block.images.length}>
          {block.images.map((image, index) => (
            <figure key={index} className="adc-figure">
              <ZoomableImage
                image={image}
                index={context.nextImageIndex()}
                total={context.imageCount}
                onOpen={context.onOpenImage}
              />
              {image.caption ? <figcaption>{image.caption}</figcaption> : null}
            </figure>
          ))}
        </div>
      )
    case 'list': {
      const items = block.items.map((item, index) => (
        <li key={index}>{item.map((child, childIndex) => renderBlock(child, childIndex, context, block.tight))}</li>
      ))
      return block.ordered ? (
        <ol key={key} start={block.start}>
          {items}
        </ol>
      ) : (
        <ul key={key}>{items}</ul>
      )
    }
  }
}

export function MarkdownContent({
  markdown,
  headingLevelOffset = 0,
  className,
  linkRel = DEFAULT_LINK_REL,
  shouldBlockProtocolRelativeLinks = false,
}: MarkdownContentProps) {
  const document = useMemo(() => parseMarkdown(markdown), [markdown])
  const images = useMemo(() => collectViewerImages(document), [document])
  const [opened, setOpened] = useState<{ readonly index: number; readonly trigger: HTMLElement } | null>(null)
  let imageCursor = 0
  const context: RenderContext = {
    linkRel,
    shouldBlockProtocolRelativeLinks,
    offset: headingLevelOffset,
    nextHeadingId: createHeadingIdGenerator(),
    nextImageIndex: () => imageCursor++,
    imageCount: images.length,
    onOpenImage: (index, trigger) => setOpened({ index, trigger }),
  }
  return (
    <div className={['adc-prose', className].filter(Boolean).join(' ')}>
      {document.children.map((block, index) => renderBlock(block, index, context))}
      {opened !== null && (
        <ImageLightbox
          images={images}
          initialIndex={opened.index}
          opener={opened.trigger}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  )
}
