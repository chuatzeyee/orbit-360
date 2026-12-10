import type { ReportTemplateDefinition } from '@orbit360/contract';
import { render, said, settle } from '../../dashboard/render.testing';
import { STANDARD_DEFINITION } from '../testing/templates.testing';
import { CopyrightLineComponent } from './copyright-line.component';

/**
 * The copyright line of a template: one line of
 * plain text the administrator types, or none. A definition written before an earlier decision has
 * no such field: the line its reports carry is shown, and stays untouched until edited.
 */

const LINE = '© 2025 Example. Not for reproduction.';

function open(
  definition: ReportTemplateDefinition,
  asRead: string | null = null,
) {
  const fixture = render(CopyrightLineComponent, { definition, asRead });
  const root = fixture.nativeElement as HTMLElement;
  const changes: ReportTemplateDefinition[] = [];
  fixture.componentInstance.changed.subscribe((d) => {
    changes.push(d);
    fixture.componentRef.setInput('definition', d);
  });
  const input = root.querySelector<HTMLInputElement>(
    'input[data-path="copyrightLine"]',
  );
  if (!input) throw new Error('no copyright line');
  const type = async (value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    await settle(fixture);
  };
  return { fixture, root, changes, input, type };
}

describe('CopyrightLineComponent', () => {
  it('shows the line the definition holds, and an empty field where it says none', () => {
    expect(
      open({ ...STANDARD_DEFINITION, copyrightLine: LINE }).input.value,
    ).toBe(LINE);
    expect(
      open({ ...STANDARD_DEFINITION, copyrightLine: null }, LINE).input.value,
    ).toBe('');
  });

  it('shows the line as reports read it where the definition has no such field', () => {
    expect(open(STANDARD_DEFINITION, LINE).input.value).toBe(LINE);
    expect(open(STANDARD_DEFINITION, null).input.value).toBe('');
  });

  it('emits the definition with the line typed, trimmed, once the field is left', async () => {
    const { changes, type } = open(STANDARD_DEFINITION);

    await type(`  ${LINE} `);

    expect(changes).toEqual([{ ...STANDARD_DEFINITION, copyrightLine: LINE }]);
    expect('copyrightLine' in STANDARD_DEFINITION).toBe(false);
  });

  it('emits no line, said outright, when the field is cleared', async () => {
    const { changes, type } = open(STANDARD_DEFINITION, LINE);

    await type('   ');

    expect(changes).toEqual([{ ...STANDARD_DEFINITION, copyrightLine: null }]);
  });

  it('emits nothing where the line is as it was', async () => {
    const before = open(STANDARD_DEFINITION, LINE);
    await before.type(LINE);
    const held = open({ ...STANDARD_DEFINITION, copyrightLine: LINE });
    await held.type(` ${LINE}`);

    expect(before.changes).toEqual([]);
    expect(held.changes).toEqual([]);
  });

  it('is one text field of 200 characters at most, with its label and its hint', () => {
    const { root, input } = open(STANDARD_DEFINITION);
    const label = root.querySelector('label');
    const hint = root.querySelector('.field-hint');

    expect(input.type).toBe('text');
    expect(input.getAttribute('maxlength')).toBe('200');
    expect(label?.getAttribute('for')).toBe(input.id);
    expect(said(label)).toBe('Copyright line (optional)');
    expect(said(hint)).toBe(
      'Shown at the foot of every page of the report. One line, up to 200 characters. Leave empty for none.',
    );
    expect(input.getAttribute('aria-describedby')).toContain(hint?.id);
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('counts the characters as they are typed', async () => {
    const { fixture, root, input } = open({
      ...STANDARD_DEFINITION,
      copyrightLine: LINE,
    });
    const count = () => said(root.querySelector('.field-count'));

    expect(count()).toBe(`${LINE.length} of 200 characters`);
    input.value = 'Ours';
    input.dispatchEvent(new Event('input'));
    await settle(fixture);

    expect(count()).toBe('4 of 200 characters');
  });

  it('says the problem at the line beside it, and ties it to the field', async () => {
    const { fixture, root, input } = open(STANDARD_DEFINITION);

    fixture.componentRef.setInput('problems', [
      { path: 'copyrightLine', message: 'Keep it to one line.' },
    ]);
    await settle(fixture);
    const error = root.querySelector('.field-error');

    expect(said(error)).toBe('Keep it to one line.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toContain(error?.id);
  });
});
