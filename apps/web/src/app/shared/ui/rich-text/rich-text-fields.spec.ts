import type { RichTextDocument } from '@orbit360/contract';
import {
  FIELD_ATTRIBUTE,
  fieldInText,
  nodesOf,
  withFieldParts,
  withFieldText,
} from './rich-text-fields';

const isField = (name: string): name is 'NAME' | 'ROLE' =>
  name === 'NAME' || name === 'ROLE';

const doc = (text: string): RichTextDocument => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

describe('fields in formatted text', () => {
  it('draws a field as a chip that cannot be typed into, between the words beside it', () => {
    const nodes = nodesOf(
      document,
      `Dear ${fieldInText('NAME')}, welcome`,
      (name) => `Field ${name}`,
    );

    expect(nodes.map((node) => node.textContent)).toEqual([
      'Dear ',
      'Field NAME',
      ', welcome',
    ]);
    const chip = nodes[1] as HTMLElement;
    expect(chip.getAttribute(FIELD_ATTRIBUTE)).toBe('NAME');
    expect(chip.getAttribute('contenteditable')).toBe('false');
  });

  it('leaves text alone where the editor offers no field', () => {
    const text = `Dear ${fieldInText('NAME')}`;

    expect(nodesOf(document, text, undefined)).toHaveLength(1);
  });

  it('makes each field a part of its own, and back again', () => {
    const before = doc(`Dear ${fieldInText('NAME')}, our ${fieldInText('ROLE')}`);

    const parts = withFieldParts<'NAME' | 'ROLE', { content: unknown[] }>(
      before,
      isField,
    );
    expect(parts.content[0]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Dear ' },
        { type: 'field', attrs: { name: 'NAME' } },
        { type: 'text', text: ', our ' },
        { type: 'field', attrs: { name: 'ROLE' } },
      ],
    });

    expect(
      withFieldText(parts as { type: 'doc'; content: unknown[] }),
    ).toEqual(before);
  });

  it('drops a name that is no field, and never prints it', () => {
    const parts = withFieldParts<'NAME' | 'ROLE', { content: unknown[] }>(
      doc(`Dear ${fieldInText('OTHER')}`),
      isField,
    );

    expect(JSON.stringify(parts)).not.toContain('OTHER');
    expect(parts.content[0]).toEqual({
      type: 'paragraph',
      content: [{ type: 'text', text: 'Dear ' }],
    });
  });
});
