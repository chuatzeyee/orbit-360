import type { RichTextDocument } from '@orbit360/contract';
import { documentOfSurface, writeToSurface } from './rich-text-dom';

function surfaceOf(html: string): HTMLElement {
  const surface = document.createElement('div');
  // Test markup only: what a browser's own editing might leave on the surface.
  surface.innerHTML = html;
  return surface;
}

const text = (words: string, ...marks: unknown[]) =>
  marks.length
    ? { type: 'text', text: words, marks }
    : { type: 'text', text: words };
const p = (...content: unknown[]) =>
  content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
const doc = (...content: unknown[]) =>
  ({ type: 'doc', content }) as RichTextDocument;
const BOLD = { type: 'bold' };
const ITALIC = { type: 'italic' };
const link = (href: string) => ({ type: 'link', attrs: { href } });

describe('reading the editing surface', () => {
  it('reads headings, paragraphs, lists, bold, italic and links', () => {
    const read = documentOfSurface(
      surfaceOf(
        '<h2>What we keep</h2>' +
          '<p>We keep <strong>very</strong> <em>little</em>; <a href="mailto:privacy@orbit360.example">write to us</a>.</p>' +
          '<ul><li>Your name</li><li>Your <b>answers</b></li></ul>' +
          '<ol><li>First</li></ol>' +
          '<h3>More</h3>',
      ),
    );
    expect(read).toEqual(
      doc(
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [text('What we keep')],
        },
        p(
          text('We keep '),
          text('very', BOLD),
          text(' '),
          text('little', ITALIC),
          text('; '),
          text('write to us', link('mailto:privacy@orbit360.example')),
          text('.'),
        ),
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [p(text('Your name'))] },
            {
              type: 'listItem',
              content: [p(text('Your '), text('answers', BOLD))],
            },
          ],
        },
        {
          type: 'orderedList',
          content: [{ type: 'listItem', content: [p(text('First'))] }],
        },
        { type: 'heading', attrs: { level: 3 }, content: [text('More')] },
      ),
    );
  });

  it('reads what a browser writes its own way: divs, styled spans, loose words and line breaks', () => {
    expect(
      documentOfSurface(
        surfaceOf(
          'Loose words<div>A line</div><div><br></div>' +
            '<div><span style="font-weight: 700">Heavy</span> and <span style="font-style: italic">slanted</span></div>' +
            '<h1>Top</h1><h5>Deep</h5>',
        ),
      ),
    ).toEqual(
      doc(
        p(text('Loose words')),
        p(text('A line')),
        p(),
        p(text('Heavy', BOLD), text(' and '), text('slanted', ITALIC)),
        { type: 'heading', attrs: { level: 2 }, content: [text('Top')] },
        { type: 'heading', attrs: { level: 3 }, content: [text('Deep')] },
      ),
    );
  });

  it('keeps the words of markup it does not know, and nothing else of it', () => {
    const read = documentOfSurface(
      surfaceOf(
        '<p onclick="alert(1)">Hello <u>there</u><img src="x" onerror="alert(1)"><script>alert(1)</script><style>p{}</style></p>' +
          '<table><tr><td>Cell</td></tr></table><iframe src="https://elsewhere.example"></iframe>',
      ),
    );
    expect(read).toEqual(doc(p(text('Hello there')), p(text('Cell'))));
    expect(JSON.stringify(read)).not.toMatch(
      /alert|onclick|onerror|iframe|src/,
    );
  });

  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '/relative',
    'ftp://elsewhere.example',
  ])('reads a link to %s as plain words', (href) => {
    const surface = document.createElement('div');
    const paragraph = document.createElement('p');
    const anchor = document.createElement('a');
    anchor.setAttribute('href', href);
    anchor.textContent = 'Read more';
    paragraph.append(anchor);
    surface.append(paragraph);
    expect(documentOfSurface(surface)).toEqual(doc(p(text('Read more'))));
  });

  it('gives the entries of a list inside a list to the outer list', () => {
    expect(
      documentOfSurface(
        surfaceOf('<ul><li>One<ul><li>Inner</li></ul></li><li>Two</li></ul>'),
      ),
    ).toEqual(
      doc({
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [p(text('One'))] },
          { type: 'listItem', content: [p(text('Inner'))] },
          { type: 'listItem', content: [p(text('Two'))] },
        ],
      }),
    );
  });

  it('joins words of the same marks, trims a line, and drops empty blocks at the end', () => {
    expect(
      documentOfSurface(
        surfaceOf(
          '<p>  One <b>two</b><b> three</b>&nbsp;</p><p><br></p><div></div>',
        ),
      ),
    ).toEqual(doc(p(text('One '), text('two three', BOLD))));
    expect(documentOfSurface(surfaceOf('<p><br></p>'))).toEqual(doc());
    expect(documentOfSurface(surfaceOf(''))).toEqual(doc());
  });

  it('does not mark a heading bold twice', () => {
    expect(
      documentOfSurface(surfaceOf('<h2><b>Title</b> <i>here</i></h2>')),
    ).toEqual(
      doc({
        type: 'heading',
        attrs: { level: 2 },
        content: [text('Title '), text('here', ITALIC)],
      }),
    );
  });
});

describe('writing to the editing surface', () => {
  const WHOLE = doc(
    { type: 'heading', attrs: { level: 2 }, content: [text('Title')] },
    p(
      text('Plain '),
      text('both', BOLD, ITALIC),
      text(' and a '),
      text('link', link('https://orbit360.example/a')),
    ),
    {
      type: 'bulletList',
      content: [{ type: 'listItem', content: [p(text('One'))] }],
    },
    {
      type: 'orderedList',
      content: [{ type: 'listItem', content: [p(text('First'))] }],
    },
    { type: 'heading', attrs: { level: 3 }, content: [text('Sub')] },
  );

  it('builds the elements of a document, which read back as the same document', () => {
    const surface = surfaceOf('<p>Old</p>');
    writeToSurface(surface, WHOLE);
    expect(Array.from(surface.children, ({ tagName }) => tagName)).toEqual([
      'H2',
      'P',
      'UL',
      'OL',
      'H3',
    ]);
    expect(surface.querySelector('a')?.getAttribute('href')).toBe(
      'https://orbit360.example/a',
    );
    expect(surface.querySelector('a')?.getAttribute('rel')).toBe(
      'noopener noreferrer',
    );
    expect(surface.textContent).not.toContain('Old');
    expect(documentOfSurface(surface)).toEqual(WHOLE);
  });

  it('writes words as text, never as markup', () => {
    const surface = surfaceOf('');
    writeToSurface(
      surface,
      doc(p(text('<img src=x onerror=alert(1)> & <b>bold</b>'))),
    );
    expect(surface.querySelector('img, b')).toBeNull();
    expect(surface.textContent).toBe(
      '<img src=x onerror=alert(1)> & <b>bold</b>',
    );
  });

  it('writes a link whose address is not allowed as plain words', () => {
    const surface = surfaceOf('');
    writeToSurface(
      surface,
      doc(p(text('Read more', link('javascript:alert(1)')))),
    );
    expect(surface.querySelector('a')).toBeNull();
    expect(surface.textContent).toBe('Read more');
  });

  it('gives an empty block a line to stand the caret in, and empties the surface for an empty document', () => {
    const surface = surfaceOf('<p>Old</p>');
    writeToSurface(surface, doc(p()));
    expect(surface.innerHTML).toBe('<p><br></p>');
    writeToSurface(surface, doc());
    expect(surface.childNodes).toHaveLength(0);
  });
});
