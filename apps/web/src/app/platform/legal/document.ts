import type {
  RichTextBlock,
  RichTextDocument,
  SitePolicy,
} from '@orbit360/contract';

/** A heading of a document. */
export const h = (text: string): RichTextBlock => ({
  type: 'heading',
  attrs: { level: 2 },
  content: [{ type: 'text', text }],
});

/** A paragraph of plain words. */
export const p = (text: string): RichTextBlock => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});

/** A list of plain sentences. */
export const list = (...items: readonly string[]): RichTextBlock => ({
  type: 'bulletList',
  content: items.map((text) => ({
    type: 'listItem',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  })),
});

/** One of Orbit's own documents, as the policy page reads a policy. */
export function orbitDocument(
  updatedAt: string,
  ...content: readonly RichTextBlock[]
): SitePolicy {
  const document: RichTextDocument = { type: 'doc', content };
  return { content: document, updatedAt: updatedAt as SitePolicy['updatedAt'] };
}
