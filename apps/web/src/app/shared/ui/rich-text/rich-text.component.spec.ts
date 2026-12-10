import { TestBed } from '@angular/core/testing';
import type { RichTextDocument } from '@orbit360/contract';
import { RichTextComponent } from './rich-text.component';

const text = (words: string, ...marks: unknown[]) =>
  marks.length
    ? { type: 'text', text: words, marks }
    : { type: 'text', text: words };
const p = (...content: unknown[]) => ({ type: 'paragraph', content });
const link = (href: string) => ({ type: 'link', attrs: { href } });

function render(content: unknown[]): HTMLElement {
  const fixture = TestBed.createComponent(RichTextComponent);
  fixture.componentRef.setInput('document', {
    type: 'doc',
    content,
  } as RichTextDocument);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('RichTextComponent', () => {
  it('draws headings, paragraphs and both kinds of list', () => {
    const root = render([
      { type: 'heading', attrs: { level: 2 }, content: [text('What we keep')] },
      { type: 'heading', attrs: { level: 3 }, content: [text('In detail')] },
      p(text('We keep very little.')),
      {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [p(text('Your name'))] }],
      },
      {
        type: 'orderedList',
        content: [
          { type: 'listItem', content: [p(text('First'))] },
          { type: 'listItem', content: [p(text('Second'))] },
        ],
      },
    ]);
    expect(root.querySelector('h2')?.textContent).toBe('What we keep');
    expect(root.querySelector('h3')?.textContent).toBe('In detail');
    expect(root.querySelector(':scope > p')?.textContent).toBe(
      'We keep very little.',
    );
    expect(root.querySelectorAll('ul > li')).toHaveLength(1);
    expect(
      Array.from(root.querySelectorAll('ol > li'), (item) =>
        item.textContent?.trim(),
      ),
    ).toEqual(['First', 'Second']);
    expect(root.querySelector('h1')).toBeNull();
  });

  it('draws bold, italic and both together, keeping the spaces between words', () => {
    const root = render([
      p(
        text('Plain '),
        text('bold', { type: 'bold' }),
        text(' '),
        text('italic', { type: 'italic' }),
        text(' and '),
        text('both', { type: 'bold' }, { type: 'italic' }),
      ),
    ]);
    expect(root.querySelector('p')?.textContent).toBe(
      'Plain bold italic and both',
    );
    expect(root.querySelector('p > strong:not(:has(em))')?.textContent).toBe(
      'bold',
    );
    expect(root.querySelector('p > em')?.textContent).toBe('italic');
    expect(root.querySelector('strong > em')?.textContent).toBe('both');
  });

  it('opens a link to the web in a new tab without handing it this page', () => {
    const anchor = render([
      p(text('our site', link('https://orbit360.example/privacy'))),
    ]).querySelector('a');
    expect(anchor?.getAttribute('href')).toBe(
      'https://orbit360.example/privacy',
    );
    expect(anchor?.getAttribute('target')).toBe('_blank');
    expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(anchor?.textContent).toBe('our site');
  });

  it('opens an address to write to in place', () => {
    const anchor = render([
      p(text('write', link('mailto:privacy@orbit360.example'))),
    ]).querySelector('a');
    expect(anchor?.getAttribute('href')).toBe(
      'mailto:privacy@orbit360.example',
    );
    expect(anchor?.hasAttribute('target')).toBe(false);
    expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    '/relative',
    'JaVaScRiPt:alert(1)',
  ])(
    'draws a stored link to %s as plain words, with no link at all',
    (href) => {
      const root = render([p(text('Read more', link(href)))]);
      expect(root.querySelector('a')).toBeNull();
      expect(root.textContent?.trim()).toBe('Read more');
    },
  );

  it('draws words as text, never as markup', () => {
    const root = render([
      p(text('<img src=x onerror=alert(1)><script>alert(1)</script>')),
    ]);
    expect(root.querySelector('img, script')).toBeNull();
    expect(root.querySelector('p')?.textContent).toBe(
      '<img src=x onerror=alert(1)><script>alert(1)</script>',
    );
  });

  it('draws nothing for an empty document', () => {
    expect(render([]).children).toHaveLength(0);
  });
});
