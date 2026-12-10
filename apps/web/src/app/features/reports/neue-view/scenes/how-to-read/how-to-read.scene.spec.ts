import { NEUE_REPORTS } from '../../testing/neue-reports';
import { renderScene } from '../../testing/scene.testing';
import { howToReadModel } from './how-to-read.model';
import { SCENE } from './how-to-read.scene';
import { HOW_WORDS } from './how-to-read.words';

const text = (el: Element | null) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('how to read this', () => {
  it('stands under its title, which takes the focus', async () => {
    const { root } = await renderScene(SCENE, 'how-to-read');
    const title = root.querySelector('h2') as HTMLElement;

    expect(title.id).toBe('nv-t-how-to-read');
    expect(title.getAttribute('tabindex')).toBe('-1');
    expect(text(title)).toBe(HOW_WORDS.title);
  });

  it('names each of its three parts by a heading', async () => {
    const { root } = await renderScene(SCENE, 'how-to-read');
    const parts = Array.from(root.querySelectorAll('section.nv-how__part'));

    expect(parts).toHaveLength(3);
    for (const part of parts) {
      const id = part.getAttribute('aria-labelledby') as string;
      expect(part.querySelector(`h3[id="${id}"]`)).not.toBeNull();
    }
  });

  it('lists who answered as a table, a row a group, with the count the server gave', async () => {
    const { root } = await renderScene(SCENE, 'how-to-read');
    const model = howToReadModel(NEUE_REPORTS.full);
    const rows = Array.from(root.querySelectorAll('.nv-groups tbody tr'));

    expect(rows).toHaveLength(model.groups.length);
    rows.forEach((row, at) => {
      expect(text(row)).toContain(model.groups[at].label);
      expect(text(row)).toContain(model.groups[at].count);
    });
  });

  it('says a withheld group is not shown, with no count beside it', async () => {
    const { root } = await renderScene(SCENE, 'how-to-read', 'peersWithheld');
    const withheld = root.querySelector(
      '.nv-groups tr[data-state="withheld"]',
    ) as HTMLElement;

    expect(text(withheld)).toContain('Not shown');
    expect(withheld.querySelector('.nv-num')).toBeNull();
  });

  it('says how anonymity works in the lines of the model, and draws the scale by its ends', async () => {
    const { root } = await renderScene(SCENE, 'how-to-read');
    const model = howToReadModel(NEUE_REPORTS.full);

    expect(
      Array.from(root.querySelectorAll('.nv-how__lines li'), text),
    ).toEqual(model.anonymity.map((line) => line.replace(/\s+/g, ' ')));
    expect(root.querySelector('.nv-bar')).not.toBeNull();
    expect(text(root.querySelector('.nv-bar__ends'))).toContain(
      String(model.scale?.max),
    );
  });

  it('gives every entrance an order', async () => {
    const { root } = await renderScene(SCENE, 'how-to-read');

    for (const el of Array.from(root.querySelectorAll('[data-in]'))) {
      expect(el.getAttribute('data-o')).toMatch(/^\d+$/);
    }
  });
});
