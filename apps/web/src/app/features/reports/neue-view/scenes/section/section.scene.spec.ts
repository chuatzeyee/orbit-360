import { NOT_SHOWN } from '../../../report-view/stand-ins/anonymity-words';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import {
  entrancesWithoutOrder,
  figuresNotInReport,
  renderScene,
  textOf,
} from '../../testing/scene.testing';
import { sectionModel } from './section.model';
import { SCENE } from './section.scene';
import { SECTION_WORDS } from './section.words';

const questions = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLElement>('.nv-section__q'));

describe('a section page', () => {
  it('is titled by its section, carried from its row of the overall picture', async () => {
    const { root } = await renderScene(SCENE, 'section-2');
    const title = root.querySelector('h2') as HTMLElement;
    expect(title.id).toBe('nv-t-section-2');
    expect(title.getAttribute('tabindex')).toBe('-1');
    expect(textOf(title)).toBe('Working with others');
    expect(title.dataset['carry']).toBe('sec-section-2');
  });

  it('draws a row a question, with the others figure and a line a group', async () => {
    const { root, source } = await renderScene(SCENE, 'section-1');
    const model = sectionModel(source.report, 'Communication');
    const rows = questions(root);
    expect(rows).toHaveLength(4);
    rows.forEach((row, at) => {
      const sent = model.rows[at];
      if (sent.kind !== 'rating') {
        throw new Error('the section is of rating questions');
      }
      expect(textOf(row.querySelector('h3'))).toBe(sent.title);
      expect(row.querySelector('.nv-section__x')?.getAttribute('title')).toBe(
        sent.text,
      );
      expect(
        row.querySelector('.nv-section__o [data-count]')?.textContent,
      ).toBe(sent.others);
      const lines = Array.from(row.querySelectorAll('.nv-section__lines li'));
      expect(
        lines.map((line) => [
          textOf(line.querySelector('.nv-section__g')),
          textOf(line.querySelector('.nv-section__n')),
        ]),
      ).toEqual(sent.lines.map((line) => [line.label, line.text]));
      expect(row.querySelectorAll('.nv-pair .nv-bar__at')).toHaveLength(2);
    });
    expect(textOf(root.querySelector('.nv-section__figure'))).toContain(
      model.figure as string,
    );
  });

  it('prints no figure the report does not hold, whatever the report', async () => {
    for (const state of [
      'full',
      'peersWithheld',
      'noSelf',
      'longTexts',
      'manyAnswers',
    ] as const) {
      const { root, source } = await renderScene(SCENE, 'section-1', state);
      expect(figuresNotInReport(root, source.report)).toEqual([]);
    }
  });

  it('keeps the line of a group that is not shown, with the words, no bar and no digit', async () => {
    const { root } = await renderScene(SCENE, 'section-1', 'peersWithheld');
    const peers = Array.from(
      root.querySelectorAll<HTMLElement>(
        '.nv-section__lines li[data-group="PEER"]',
      ),
    );
    expect(peers).toHaveLength(4);
    for (const line of peers) {
      expect(line.dataset['state']).toBe('withheld');
      expect(textOf(line.querySelector('.nv-section__g'))).toBe('Peers');
      expect(textOf(line.querySelector('.nv-section__n'))).toBe(NOT_SHOWN);
      expect(line.children).toHaveLength(2);
      expect(line.querySelector('.nv-bar')).toBeNull();
      expect(line.querySelector('.nv-num')).toBeNull();
    }
    const notes = root.querySelectorAll('.nv-notes p');
    expect(notes).toHaveLength(1);
    expect(textOf(notes[0])).not.toMatch(/\d/);
  });

  it('says No rating on the own line and draws others alone, where the person gave no answer', async () => {
    const { root } = await renderScene(SCENE, 'section-1', 'noSelf');
    const own = root.querySelector(
      '.nv-section__lines li[data-group="SELF"]',
    ) as HTMLElement;
    expect(textOf(own.querySelector('.nv-section__n'))).toBe(
      SECTION_WORDS.noRating,
    );
    expect(root.querySelector('.nv-bar__at--self')).toBeNull();
    expect(textOf(root.querySelector('.nv-legend'))).not.toContain(
      SECTION_WORDS.self,
    );
    expect(textOf(root.querySelector('.nv-notes'))).toContain(
      'No self-assessment was submitted.',
    );
  });

  it('holds a long title whole for a reader, and sets a long section closer', async () => {
    const { root } = await renderScene(SCENE, 'section-1', 'longTexts');
    const first = questions(root)[0];
    const sent = NEUE_REPORTS.longTexts.questions[0];
    expect(textOf(first.querySelector('h3'))).toBe(sent.title);
    expect(first.querySelector('h3')?.getAttribute('title')).toBe(sent.title);
    expect(
      root
        .querySelector('.nv-section__rows')
        ?.classList.contains('nv-is-dense'),
    ).toBe(true);
  });

  it('draws a choice question as its options, a tally a group', async () => {
    const { root } = await renderScene(SCENE, 'section-1', 'manyAnswers');
    const choice = questions(root)[0];
    expect(choice.dataset['kind']).toBe('choice');
    const options = Array.from(
      choice.querySelectorAll('.nv-section__options li'),
    );
    expect(options).toHaveLength(3);
    expect(textOf(options[0])).toContain('In meetings');
    const peers = options[0].querySelector(
      '.nv-section__tally[data-group="PEER"]',
    ) as HTMLElement;
    expect(peers.querySelector('.nv-ticks')?.children).toHaveLength(2);
    expect(textOf(peers.querySelector('.nv-sub'))).toBe('Peers');
    expect(textOf(peers.querySelector('b'))).toBe('2');
  });

  it('gives every entrance an order', async () => {
    const { root } = await renderScene(SCENE, 'section-1', 'manyAnswers');
    expect(entrancesWithoutOrder(root)).toEqual([]);
  });
});
