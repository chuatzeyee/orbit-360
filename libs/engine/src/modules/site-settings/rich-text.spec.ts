import {
  SITE_POLICY_MAX_BLOCKS,
  SITE_POLICY_MAX_CHARACTERS,
  type RichTextDocument,
} from '@orbit360/contract';
import {
  SITE_POLICY_MAX_RUNS,
  checkRichText,
  isAllowedLink,
  isEmptyRichText,
  plainTextOf,
  sameRichText,
} from './rich-text';

const text = (words: string, ...marks: unknown[]) =>
  marks.length
    ? { type: 'text', text: words, marks }
    : { type: 'text', text: words };
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
const doc = (...content: unknown[]) => ({ type: 'doc', content });
const link = (href: string) => ({ type: 'link', attrs: { href } });

const WHOLE = doc(
  { type: 'heading', attrs: { level: 2 }, content: [text('What we keep')] },
  paragraph(
    text('We keep '),
    text('very', { type: 'bold' }),
    text(' little', { type: 'italic' }),
    text('; write to us', link('mailto:privacy@orbit360.example')),
  ),
  {
    type: 'bulletList',
    content: [
      { type: 'listItem', content: [paragraph(text('Your name'))] },
      { type: 'listItem', content: [paragraph(text('Your answers'))] },
    ],
  },
  {
    type: 'orderedList',
    content: [{ type: 'listItem', content: [paragraph(text('First'))] }],
  },
  { type: 'heading', attrs: { level: 3 } },
  { type: 'paragraph' },
);

describe('formatted text', () => {
  it('accepts every part of the closed set and returns an equal copy', () => {
    const checked = checkRichText(WHOLE);
    expect(checked).toEqual({ ok: true, document: WHOLE });
    expect(checked.ok && checked.document).not.toBe(WHOLE);
  });

  it('accepts a document with nothing in it', () => {
    expect(checkRichText(doc())).toEqual({ ok: true, document: doc() });
  });

  it.each([
    ['nothing', null, ''],
    ['text', '<p>Hello</p>', ''],
    ['a list', [], ''],
    ['another root', { type: 'paragraph', content: [] }, 'type'],
    ['a root without content', { type: 'doc' }, 'content'],
    ['a field of its own', { ...doc(), html: '<b>x</b>' }, ''],
  ])('refuses %s as a document', (_, value, path) => {
    expect(checkRichText(value)).toEqual({ ok: false, reason: 'SHAPE', path });
  });

  it.each([
    [
      'a block it does not know',
      doc({ type: 'image', attrs: { src: 'x' } }),
      'content.0',
    ],
    ['a table', doc({ type: 'table', content: [] }), 'content.0'],
    [
      'a first-level heading',
      doc({ type: 'heading', attrs: { level: 1 } }),
      'content.0.attrs.level',
    ],
    [
      'a heading with another attribute',
      doc({ type: 'heading', attrs: { level: 2, id: 'x' } }),
      'content.0.attrs',
    ],
    [
      'an attribute on a paragraph',
      doc({ type: 'paragraph', attrs: { style: 'x' } }),
      'content.0',
    ],
    ['an empty run', doc(paragraph(text(''))), 'content.0.content.0'],
    [
      'a run that is not text',
      doc(paragraph({ type: 'hardBreak' })),
      'content.0.content.0',
    ],
    [
      'a mark it does not know',
      doc(paragraph(text('x', { type: 'underline' }))),
      'content.0.content.0.marks.0',
    ],
    [
      'a mark twice',
      doc(paragraph(text('x', { type: 'bold' }, { type: 'bold' }))),
      'content.0.content.0.marks',
    ],
    [
      'a link with another attribute',
      doc(
        paragraph(
          text('x', {
            type: 'link',
            attrs: { href: 'https://a.example', onclick: 'x' },
          }),
        ),
      ),
      'content.0.content.0.marks.0.attrs',
    ],
    [
      'an empty list',
      doc({ type: 'bulletList', content: [] }),
      'content.0.content',
    ],
    [
      'a list inside a list',
      doc({
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'bulletList', content: [] }] },
        ],
      }),
      'content.0.content.0.content.0',
    ],
    [
      'a list item holding nothing',
      doc({
        type: 'orderedList',
        content: [{ type: 'listItem', content: [] }],
      }),
      'content.0.content.0',
    ],
  ])('refuses %s, naming where it stands', (_, value, path) => {
    expect(checkRichText(value)).toEqual({ ok: false, reason: 'SHAPE', path });
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:x',
    'file:///etc/passwd',
    '//elsewhere.example',
    '/relative',
    'https://a.example/"onmouseover="x',
    'https://a.example/ b',
    'https://',
    '',
  ])('refuses the link %j', (href) => {
    expect(isAllowedLink(href)).toBe(false);
    expect(checkRichText(doc(paragraph(text('x', link(href)))))).toEqual({
      ok: false,
      reason: 'LINK',
      path: 'content.0.content.0.marks.0.attrs.href',
    });
  });

  it.each([
    'https://orbit360.example/privacy',
    'http://orbit360.example',
    'HTTPS://ORBIT360.EXAMPLE/a?b=c#d',
    'mailto:privacy@orbit360.example',
  ])('accepts the link %j', (href) => {
    expect(isAllowedLink(href)).toBe(true);
  });

  it('refuses a link that is not text, and one longer than the bound', () => {
    expect(isAllowedLink(7)).toBe(false);
    expect(isAllowedLink(`https://a.example/${'a'.repeat(2000)}`)).toBe(false);
  });

  it('refuses more text than a policy may hold', () => {
    const half = 'a'.repeat(SITE_POLICY_MAX_CHARACTERS / 2);
    expect(
      checkRichText(doc(paragraph(text(half)), paragraph(text(half)))).ok,
    ).toBe(true);
    expect(
      checkRichText(
        doc(paragraph(text(half)), paragraph(text(half), text('b'))),
      ),
    ).toEqual({
      ok: false,
      reason: 'TOO_LONG',
      path: 'content.1.content.1',
    });
  });

  it('refuses more blocks than a policy may hold, list items counted', () => {
    const blocks = Array.from({ length: SITE_POLICY_MAX_BLOCKS }, () => ({
      type: 'paragraph',
    }));
    expect(checkRichText(doc(...blocks)).ok).toBe(true);
    expect(checkRichText(doc(...blocks, { type: 'paragraph' }))).toMatchObject({
      ok: false,
      reason: 'TOO_LONG',
    });
    const items = Array.from({ length: SITE_POLICY_MAX_BLOCKS }, () => ({
      type: 'listItem',
      content: [paragraph(text('x'))],
    }));
    expect(
      checkRichText(doc({ type: 'bulletList', content: items })),
    ).toMatchObject({
      ok: false,
      reason: 'TOO_LONG',
    });
  });

  it('counts every paragraph of a list item after its first as a block', () => {
    const itemOf = (paragraphs: number) => ({
      type: 'listItem',
      content: Array.from({ length: paragraphs }, () => ({
        type: 'paragraph',
      })),
    });
    const list = (paragraphs: number) =>
      doc({ type: 'bulletList', content: [itemOf(paragraphs)] });
    // The list and its item are two; the item's first paragraph is the item's own.
    expect(checkRichText(list(SITE_POLICY_MAX_BLOCKS - 1)).ok).toBe(true);
    expect(checkRichText(list(SITE_POLICY_MAX_BLOCKS))).toEqual({
      ok: false,
      reason: 'TOO_LONG',
      path: `content.0.content.0.content.${SITE_POLICY_MAX_BLOCKS - 1}`,
    });
  });

  it('counts the address of a link towards the text a policy may hold', () => {
    const address = `https://a.example/${'a'.repeat(1000)}`;
    const linked = (count: number) =>
      doc(
        paragraph(
          ...Array.from({ length: count }, () => text('x', link(address))),
        ),
      );
    const fit = Math.floor(SITE_POLICY_MAX_CHARACTERS / (address.length + 1));
    expect(checkRichText(linked(fit)).ok).toBe(true);
    expect(checkRichText(linked(fit + 1))).toEqual({
      ok: false,
      reason: 'TOO_LONG',
      path: `content.0.content.${fit}`,
    });
  });

  it('refuses more runs of text than a policy may hold', () => {
    const runs = (count: number) =>
      doc(
        paragraph(
          ...Array.from({ length: count }, (_, at) =>
            at % 2 ? text('a') : text('b', { type: 'bold' }),
          ),
        ),
      );
    expect(checkRichText(runs(SITE_POLICY_MAX_RUNS)).ok).toBe(true);
    expect(checkRichText(runs(SITE_POLICY_MAX_RUNS + 1))).toEqual({
      ok: false,
      reason: 'TOO_LONG',
      path: `content.0.content.${SITE_POLICY_MAX_RUNS}`,
    });
  });

  it('reads the words of a document, one block to a line', () => {
    expect(plainTextOf(WHOLE as RichTextDocument)).toBe(
      'What we keep\nWe keep very little; write to us\nYour name\nYour answers\nFirst\n\n',
    );
  });

  it('knows a document that says nothing', () => {
    expect(isEmptyRichText(doc() as RichTextDocument)).toBe(true);
    expect(
      isEmptyRichText(
        doc({ type: 'paragraph' }, paragraph(text('  '))) as RichTextDocument,
      ),
    ).toBe(true);
    expect(isEmptyRichText(WHOLE as RichTextDocument)).toBe(false);
  });

  it('compares two documents part for part', () => {
    const copy = JSON.parse(JSON.stringify(WHOLE)) as RichTextDocument;
    expect(sameRichText(WHOLE as RichTextDocument, copy)).toBe(true);
    expect(
      sameRichText(WHOLE as RichTextDocument, doc() as RichTextDocument),
    ).toBe(false);
  });
});
