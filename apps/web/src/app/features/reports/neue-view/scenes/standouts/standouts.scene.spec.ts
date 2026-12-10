import { blockOf } from '../../../report-view/layout-find';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import { withAdded, withBlock } from '../../testing/neue-templates';
import {
  entrancesWithoutOrder,
  figuresNotInReport,
  renderScene,
  textOf,
} from '../../testing/scene.testing';
import { standoutsModel } from './standouts.model';
import { SCENE } from './standouts.scene';
import { STANDOUTS_WORDS } from './standouts.words';

describe('strengths and areas to grow', () => {
  it('stands under its title, which takes the focus', async () => {
    const { root } = await renderScene(SCENE, 'standouts');
    const title = root.querySelector('h2') as HTMLElement;
    expect(title.id).toBe('nv-t-standouts');
    expect(title.getAttribute('tabindex')).toBe('-1');
    expect(textOf(title)).toBe(STANDOUTS_WORDS.title);
  });

  it('draws two named columns, strengths first, each item with its kind, its name and the server sentence', async () => {
    const { root, source } = await renderScene(SCENE, 'standouts');
    const model = standoutsModel(source.report);
    const columns = Array.from(
      root.querySelectorAll<HTMLElement>('.nv-standouts__col'),
    );
    expect(columns.map((column) => column.dataset['side'])).toEqual([
      'strengths',
      'grow',
    ]);
    for (const column of columns) {
      const id = column.getAttribute('aria-labelledby') as string;
      expect(column.querySelector(`h3[id="${id}"]`)).not.toBeNull();
    }
    expect(textOf(columns[0].querySelector('h3'))).toBe(
      STANDOUTS_WORDS.strengths,
    );
    expect(textOf(columns[1].querySelector('h3'))).toBe(STANDOUTS_WORDS.grow);
    const items = Array.from(columns[0].querySelectorAll('li'));
    expect(items).toHaveLength(model.strengths.length);
    expect(items.length).toBeGreaterThan(0);
    items.forEach((item, at) => {
      const sent = model.strengths[at];
      expect(textOf(item)).toContain(sent.label);
      expect(textOf(item)).toContain(sent.name);
      expect(textOf(item)).toContain(sent.sentence);
      expect(item.querySelectorAll('.nv-bar__at')).toHaveLength(1);
    });
  });

  it('draws the lists of the template with the figure the server wrote, and says None listed for an empty one', async () => {
    const report = withAdded(NEUE_REPORTS.full, {
      kind: 'STRENGTHS_AND_AREAS',
      title: null,
      beside: false,
      level: 'QUESTION',
      strengths: [
        {
          itemKind: 'COMPETENCY',
          key: 'k',
          name: 'Listed by the server',
          others: { outcome: 'RELEASED', text: '4.7', band: null },
        },
      ],
      areas: [],
      countsPerMap: null,
      note: 'Too little differs to list areas.',
    });
    const { root } = await renderScene(SCENE, 'standouts', report);
    const [strengths, grow] = Array.from(
      root.querySelectorAll('.nv-standouts__col'),
    );
    expect(textOf(strengths.querySelector('li'))).toContain(
      'Listed by the server',
    );
    expect(strengths.querySelector('[data-count]')?.textContent).toBe('4.7');
    expect(grow.querySelector('li')).toBeNull();
    expect(textOf(grow.querySelector('.nv-standouts__none'))).toBe(
      STANDOUTS_WORDS.none,
    );
    expect(textOf(root.querySelector('.nv-notes'))).toBe(
      'Too little differs to list areas.',
    );
  });

  it('prints no figure the report does not hold', async () => {
    for (const state of ['full', 'peersWithheld', 'noSelf'] as const) {
      const { root, source } = await renderScene(SCENE, 'standouts', state);
      expect(figuresNotInReport(root, source.report)).toEqual([]);
    }
  });

  it('draws the note alone where the server listed nothing', async () => {
    const report = withBlock(NEUE_REPORTS.full, 'HIGHLIGHTS', (block) => ({
      ...block,
      items: [],
      noGap: 'No gap of 1.0 or more between self and others.',
    }));
    expect(blockOf(report.layout, 'HIGHLIGHTS')?.items).toEqual([]);
    const { root } = await renderScene(SCENE, 'standouts', report);
    expect(root.querySelector('.nv-standouts')).toBeNull();
    expect(textOf(root.querySelector('.nv-notes'))).toBe(
      'No gap of 1.0 or more between self and others.',
    );
  });

  it('gives every entrance an order', async () => {
    const { root } = await renderScene(SCENE, 'standouts');
    expect(entrancesWithoutOrder(root)).toEqual([]);
  });
});
