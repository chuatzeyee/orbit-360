import { TestBed } from '@angular/core/testing';
import { SiteSettingsStore } from '../../../../../core/site/site-settings.store';
import { someSettings } from '../../../../../core/site/site.testing';
import {
  entrancesWithoutOrder,
  renderScene,
  textOf,
} from '../../testing/scene.testing';
import { KINDS, SCENE } from './closing.scene';
import { CLOSING_WORDS } from './closing.words';

describe('the closing page', () => {
  it('stands under its title, which takes the focus', async () => {
    const { root } = await renderScene(SCENE, 'closing');
    const title = root.querySelector('h2') as HTMLElement;
    expect(title.id).toBe('nv-t-closing');
    expect(title.getAttribute('tabindex')).toBe('-1');
    expect(textOf(title)).toBe(CLOSING_WORDS.title);
  });

  it('lists three things to do, and says whose report it was', async () => {
    const { root, source } = await renderScene(SCENE, 'closing');
    expect(
      Array.from(root.querySelectorAll('.nv-closing__steps li'), (el) =>
        textOf(el.lastElementChild),
      ),
    ).toEqual([...CLOSING_WORDS.steps]);
    const whose = textOf(root.querySelector('.nv-closing__whose'));
    expect(whose).toContain(source.report.ratee.displayName);
    expect(whose).toContain(source.report.cycle.name);
  });

  it('draws the ring of the deck, a tick a page, which the strip comes down into', async () => {
    const { root, source } = await renderScene(SCENE, 'closing');
    const ring = root.querySelector('.nv-ring') as HTMLElement;
    expect(ring.dataset['in']).toBe('ring');
    expect(Object.keys(KINDS)).toEqual(['ring']);
    expect(ring.getAttribute('role')).toBe('img');
    expect(ring.getAttribute('aria-label')).toMatch(/15 pages/);
    const ticks = Array.from(ring.querySelectorAll<HTMLElement>('.nv-ring__t'));
    expect(ticks).toHaveLength(source.deck.entries.length);
    expect(ticks.map((tick) => tick.dataset['i'])).toEqual(
      source.deck.entries.map((entry) => String(entry.index)),
    );
  });

  it('ends with the copyright line of the site, whole in its title', async () => {
    const settings = someSettings();
    const { root, fixture } = await renderScene(SCENE, 'closing');
    TestBed.inject(SiteSettingsStore).set(settings);
    fixture.detectChanges();
    const line = root.querySelector('.nv-closing__copy') as HTMLElement;
    expect(textOf(line)).toBe(settings.copyrightLine);
    expect(line.getAttribute('title')).toBe(settings.copyrightLine);
  });

  it('draws no copyright line where the site has none', async () => {
    const { root } = await renderScene(SCENE, 'closing');
    expect(root.querySelector('.nv-closing__copy')).toBeNull();
  });

  it('gives every entrance an order', async () => {
    const { root } = await renderScene(SCENE, 'closing');
    expect(entrancesWithoutOrder(root)).toEqual([]);
  });
});
