import type { ReportTemplateDefinition } from '@orbit360/contract';
import { allSaid, render, said, settle } from '../../dashboard/render.testing';
import { STANDARD_DEFINITION } from '../testing/templates.testing';
import { BlockListComponent } from './block-list.component';

function open(
  definition: ReportTemplateDefinition = STANDARD_DEFINITION,
  problems = [] as { path: string; message: string }[],
) {
  const fixture = render(BlockListComponent, {
    definition,
    selected: 1,
    problems,
  });
  const root = fixture.nativeElement as HTMLElement;
  const changes: ReportTemplateDefinition[] = [];
  const chosen: number[] = [];
  fixture.componentInstance.changed.subscribe((d) => {
    changes.push(d);
    fixture.componentRef.setInput('definition', d);
  });
  fixture.componentInstance.selected.subscribe((i: number) => chosen.push(i));
  const row = (title: string) => {
    const found = Array.from(
      root.querySelectorAll<HTMLElement>('li.block'),
    ).find((li) => said(li.querySelector('.block-name')).startsWith(title));
    if (!found) throw new Error(`no block "${title}"`);
    return found;
  };
  const press = (li: HTMLElement, label: string) => {
    const button = li.querySelector<HTMLButtonElement>(
      `button[aria-label^="${label}"]`,
    );
    if (!button) throw new Error(`no "${label}" in that row`);
    button.click();
  };
  return { fixture, root, changes, chosen, row, press };
}

describe('BlockListComponent', () => {
  it('lists every block in order, by its title and its kind', () => {
    const { root } = open();

    expect(allSaid(root, 'li.block .block-name')).toEqual([
      'Head',
      'Summary',
      'Notice of groups not shown',
      'Highlights',
      'Who responded',
      'By category By competency',
      'By rater group',
      'Spread of ratings',
      'Question by question',
      'Comments',
      'How anonymity works in this report',
    ]);
  });

  it('offers no way to remove or move the head, nor to remove who responded or the account of anonymity', () => {
    const { row } = open();

    for (const fixed of ['Head', 'How anonymity works in this report']) {
      expect(row(fixed).querySelector('button[aria-label^="Move"]')).toBeNull();
      expect(
        row(fixed).querySelector('button[aria-label^="Remove"]'),
      ).toBeNull();
    }
    expect(
      row('Who responded').querySelector('button[aria-label^="Remove"]'),
    ).toBeNull();
    expect(
      row('Who responded').querySelector('button[aria-label^="Move up"]'),
    ).not.toBeNull();
  });

  it('moves a block with the keyboard and says where it went', async () => {
    const { fixture, root, changes, row, press } = open();

    press(row('By category'), 'Move up');
    await settle(fixture);

    expect(changes.at(-1)?.blocks[4].kind).toBe('BY_COMPETENCY');
    expect(allSaid(root, '[role="status"]')).toContain(
      'By category moved to position 4 of 9.',
    );
    expect(row('By category').contains(document.activeElement)).toBe(true);
  });

  it('adds strengths and areas to develop, then removes the spread of ratings', async () => {
    const { fixture, root, changes, chosen, row, press } = open();
    const kind = root.querySelector<HTMLSelectElement>(
      'select[name="add-kind"]',
    );
    if (!kind) throw new Error('no list of kinds');
    expect(
      Array.from(kind.options, (o) => o.textContent?.trim()),
    ).not.toContain('Overall average');

    kind.value = 'STRENGTHS_AND_AREAS';
    kind.dispatchEvent(new Event('change'));
    root.querySelector<HTMLButtonElement>('button.add')?.click();
    await settle(fixture);

    expect(changes.at(-1)?.blocks.at(-2)?.kind).toBe('STRENGTHS_AND_AREAS');
    expect(chosen.at(-1)).toBe(STANDARD_DEFINITION.blocks.length - 1);

    press(row('Spread of ratings'), 'Remove');
    await settle(fixture);
    expect(changes.at(-1)?.blocks.map((b) => b.kind)).not.toContain('SPREAD');
  });

  it('removing a block above the open one keeps the same block open', async () => {
    const { fixture, chosen, row, press } = open();
    fixture.componentRef.setInput('selected', 8);
    await settle(fixture);

    press(row('Notice of groups not shown'), 'Remove');
    await settle(fixture);

    expect(chosen.at(-1)).toBe(7);
    expect(
      said(row('Question by question').querySelector('.block-open')),
    ).toContain('Question by question');
    expect(
      row('Question by question')
        .querySelector('.block-open')
        ?.getAttribute('aria-current'),
    ).toBe('true');
  });

  it('removing the open block opens the block now in its place', async () => {
    const { fixture, row, press } = open();
    fixture.componentRef.setInput('selected', 7);
    await settle(fixture);

    press(row('Spread of ratings'), 'Remove');
    await settle(fixture);

    expect(fixture.componentInstance.selected()).toBe(7);
    expect(
      row('Question by question')
        .querySelector('.block-open')
        ?.getAttribute('aria-current'),
    ).toBe('true');
  });

  it('after a removal, focus goes to the block now in its place, never to the top of the page', async () => {
    const { fixture, row, press } = open();
    const remove = row(
      'Notice of groups not shown',
    ).querySelector<HTMLButtonElement>('button[aria-label^="Remove"]');
    remove?.focus();

    press(row('Notice of groups not shown'), 'Remove');
    await settle(fixture);

    expect(document.activeElement).toBe(
      row('Highlights').querySelector('.block-open'),
    );
  });

  it('marks a block that has a problem, in words', () => {
    const { row } = open(STANDARD_DEFINITION, [
      { path: 'blocks.3.title', message: 'Too long.' },
    ]);

    expect(said(row('Highlights'))).toContain('1 problem');
  });
});
