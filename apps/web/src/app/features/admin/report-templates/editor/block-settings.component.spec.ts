import type { ReportBlock, ReportTemplateDefinition } from '@orbit360/contract';
import { allSaid, render, said, settle } from '../../dashboard/render.testing';
import {
  BANDED_DEFINITION,
  STANDARD_DEFINITION,
} from '../testing/templates.testing';
import { addBlock } from './definition-edits';
import { BlockSettingsComponent } from './block-settings.component';

function open(
  definition: ReportTemplateDefinition,
  index: number,
  problems = [] as { path: string; message: string }[],
) {
  const fixture = render(BlockSettingsComponent, {
    definition,
    index,
    problems,
    survey: null,
  });
  const root = fixture.nativeElement as HTMLElement;
  const changes: ReportBlock[] = [];
  fixture.componentInstance.blockChange.subscribe((b) => changes.push(b));
  const control = <T extends HTMLElement>(name: string) => {
    const found = root.querySelector<T>(`[name="${name}"]`);
    if (!found) throw new Error(`no control ${name}`);
    return found;
  };
  const type = (name: string, value: string) => {
    const input = control<HTMLInputElement>(name);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  return { fixture, root, changes, control, type };
}

const strengths = addBlock(STANDARD_DEFINITION, 'STRENGTHS_AND_AREAS');
const strengthsAt = strengths.blocks.length - 2;

describe('BlockSettingsComponent', () => {
  it('read only, a field is not marked "Required.": nothing can be filled in', () => {
    const fixture = render(BlockSettingsComponent, {
      definition: strengths,
      index: strengthsAt,
      problems: [],
      survey: null,
      readOnly: true,
    });
    const root = fixture.nativeElement as HTMLElement;

    expect(said(root)).not.toContain('Required.');
    expect(said(open(strengths, strengthsAt).root)).toContain('Required.');
  });

  it('says the head has no settings and is always first', () => {
    const { root } = open(STANDARD_DEFINITION, 0);

    expect(said(root)).toContain(
      'The head is always first and has no settings.',
    );
    expect(root.querySelector('input')).toBeNull();
  });

  it('gives a block its own title', () => {
    const { changes, type } = open(strengths, strengthsAt);

    type('title', 'Where you stand out');

    expect(changes.at(-1)).toMatchObject({
      kind: 'STRENGTHS_AND_AREAS',
      title: 'Where you stand out',
    });
  });

  it('says beside the title what is wrong with it', () => {
    const { root } = open(STANDARD_DEFINITION, 1, [
      { path: 'blocks.1.title', message: 'Give this block a title.' },
    ]);

    expect(said(root.querySelector('.field-error'))).toBe(
      'Give this block a title.',
    );
    expect(
      root.querySelector('input[name="title"]')?.getAttribute('aria-invalid'),
    ).toBe('true');
  });

  it('says the wording of the account of anonymity is fixed', () => {
    const { root } = open(
      STANDARD_DEFINITION,
      STANDARD_DEFINITION.blocks.length - 1,
    );

    expect(said(root)).toContain('Its wording is fixed');
  });

  it('offers strengths and areas by highest and lowest, and by band only once there is a band scheme', () => {
    const plain = open(strengths, strengthsAt);
    expect(allSaid(plain.root, 'fieldset.selection label')).toEqual([
      'Highest and lowest averages',
    ]);

    const banded = addBlock(BANDED_DEFINITION, 'STRENGTHS_AND_AREAS');
    const withBands = open(banded, banded.blocks.length - 2);
    expect(allSaid(withBands.root, 'fieldset.selection label')).toEqual([
      'Highest and lowest averages',
      'By band',
    ]);
  });

  it('sets how many strengths and areas, from 1 to 10', async () => {
    const { fixture, changes, control, type } = open(strengths, strengthsAt);

    expect(control<HTMLInputElement>('strengths').max).toBe('10');
    type('strengths', '2');
    await settle(fixture);

    expect(changes.at(-1)).toMatchObject({
      selection: { kind: 'HIGHEST_AND_LOWEST', strengths: 2, areas: 3 },
    });
  });

  it('leaves a count out of range as typed until the box is left, then brings it into 1 to 10', async () => {
    const { fixture, changes, control, type } = open(strengths, strengthsAt);
    const before = changes.length;

    type('strengths', '0');
    await settle(fixture);
    expect(control<HTMLInputElement>('strengths').value).toBe('0');
    expect(changes.length).toBe(before);

    control<HTMLInputElement>('strengths').dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(control<HTMLInputElement>('strengths').value).toBe('1');
    expect(changes.at(-1)).toMatchObject({
      selection: { kind: 'HIGHEST_AND_LOWEST', strengths: 1 },
    });
  });

  it('asks for a label when comment counts are shown', async () => {
    const who = STANDARD_DEFINITION.blocks.findIndex(
      (b) => b.kind === 'WHO_RESPONDED',
    );
    const { fixture, changes, control } = open(STANDARD_DEFINITION, who);

    control<HTMLInputElement>('commentCounts').click();
    await settle(fixture);

    expect(changes.at(-1)).toMatchObject({
      commentCounts: true,
      commentLabel: 'Comments',
    });
  });

  it('writes the text of a text block as plain text', () => {
    const text = addBlock(STANDARD_DEFINITION, 'TEXT');
    const { changes, control } = open(text, text.blocks.length - 2);
    const area = control<HTMLTextAreaElement>('text');

    area.value =
      'These results are for your development conversation.<b>Note</b>';
    area.dispatchEvent(new Event('input'));

    expect(changes.at(-1)).toMatchObject({
      text: 'These results are for your development conversation.<b>Note</b>',
    });
  });

  it('offers band display for rater groups only with a band scheme', () => {
    const at = STANDARD_DEFINITION.blocks.findIndex(
      (b) => b.kind === 'BY_RATER_GROUP',
    );
    const plain = open(STANDARD_DEFINITION, at);
    expect(
      Array.from(
        plain.control<HTMLSelectElement>('showing').options,
        (o) => o.value,
      ),
    ).toEqual(['FIGURES']);

    const banded = open(BANDED_DEFINITION, at);
    expect(
      Array.from(
        banded.control<HTMLSelectElement>('showing').options,
        (o) => o.value,
      ),
    ).toEqual(['FIGURES', 'BANDS', 'FIGURES_AND_BANDS']);
  });
});
