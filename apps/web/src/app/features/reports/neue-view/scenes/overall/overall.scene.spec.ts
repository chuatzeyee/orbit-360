import { deckOf } from '../../deck/deck-of';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import {
  entrancesWithoutOrder,
  figuresNotInReport,
  renderScene,
  textOf,
} from '../../testing/scene.testing';
import { overallModel } from './overall.model';
import { SCENE } from './overall.scene';
import { OVERALL_WORDS } from './overall.words';

describe('the overall picture', () => {
  it('stands under its title, which takes the focus', async () => {
    const { root } = await renderScene(SCENE, 'overall');
    const title = root.querySelector('h2') as HTMLElement;
    expect(title.id).toBe('nv-t-overall');
    expect(title.getAttribute('tabindex')).toBe('-1');
    expect(textOf(title)).toBe(OVERALL_WORDS.title);
  });

  it('draws the others figure large, as a figure that counts, with what it is read against', async () => {
    const { root, source } = await renderScene(SCENE, 'overall');
    const model = overallModel(source.report, source.deck);
    const figure = root.querySelector('.nv-overall__figure') as HTMLElement;
    expect(figure.querySelector('[data-count]')?.textContent).toBe(
      model.others,
    );
    expect(textOf(figure)).toContain('out of 5');
    expect(root.querySelectorAll('.nv-pair .nv-bar__at')).toHaveLength(2);
    expect(textOf(root.querySelector('.nv-legend'))).toContain(
      `${OVERALL_WORDS.self} ${model.self}`,
    );
  });

  it('prints no figure the report does not hold', async () => {
    for (const state of ['full', 'peersWithheld', 'noSelf'] as const) {
      const { root, source } = await renderScene(SCENE, 'overall', state);
      expect(figuresNotInReport(root, source.report)).toEqual([]);
    }
  });

  it('draws a row a section, and a press on one asks the stage for its page', async () => {
    const { root, nav, source } = await renderScene(SCENE, 'overall');
    const model = overallModel(source.report, source.deck);
    const rows = Array.from(
      root.querySelectorAll<HTMLElement>('.nv-overall__rows li'),
    );
    expect(rows).toHaveLength(model.sections.length);
    expect(textOf(rows[0])).toContain('Communication');
    expect(textOf(rows[0])).toContain(model.sections[0].text as string);
    const button = rows[1].querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe(
      OVERALL_WORDS.open('Working with others'),
    );
    button.click();
    expect(nav.goTo).toHaveBeenCalledWith('section-2');
    expect(
      rows[0].querySelector('[data-carry]')?.getAttribute('data-carry'),
    ).toBe('sec-section-1');
  });

  it('says in words that a section on another scale has no figure here, with no track', async () => {
    const { root } = await renderScene(SCENE, 'overall');
    const last = Array.from(root.querySelectorAll('.nv-overall__rows li')).at(
      -1,
    ) as HTMLElement;
    expect(textOf(last)).toContain(OVERALL_WORDS.otherScale);
    expect(last.querySelector('.nv-bar')).toBeNull();
    expect(last.querySelector('.nv-num')).toBeNull();
  });

  it('says there is no own rating, and draws no own mark, where the person gave none', async () => {
    const { root } = await renderScene(SCENE, 'overall', 'noSelf');
    expect(root.querySelector('.nv-bar__at--self')).toBeNull();
    expect(textOf(root.querySelector('.nv-legend'))).toContain(
      OVERALL_WORDS.noSelf,
    );
  });

  it('draws eight sections as eight rows', async () => {
    const { root } = await renderScene(SCENE, 'overall', 'eightSections');
    expect(root.querySelectorAll('.nv-overall__rows li')).toHaveLength(8);
    expect(
      deckOf(NEUE_REPORTS.eightSections).entries.filter(
        (entry) => entry.module === 'section',
      ),
    ).toHaveLength(8);
  });

  it('gives every entrance an order', async () => {
    const { root } = await renderScene(SCENE, 'overall');
    expect(entrancesWithoutOrder(root)).toEqual([]);
  });
});
