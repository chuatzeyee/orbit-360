import { deckOf } from './deck/deck-of';
import { NEUE_REPORTS } from './testing/neue-reports';
import { probe, reduce, stageBench } from './testing/stage.testing';

const DECK = deckOf(NEUE_REPORTS.full);
const KEYS = DECK.entries.map((entry) => entry.key);

describe('NeueViewComponent', () => {
  const bench = stageBench();
  const { draw } = bench;

  describe('opening', () => {
    it('opens its dialog as a modal once, named by the person whose report it is', async () => {
      const { dialog, showModal, restsOn } = await draw();
      await restsOn('cover');

      expect(showModal).toHaveBeenCalledTimes(1);
      expect(dialog.open).toBe(true);
      expect(dialog.classList.contains('nv-stage')).toBe(true);
      expect(dialog.getAttribute('aria-label')).toBe(
        `Neue, the report of ${NEUE_REPORTS.full.ratee.displayName}`,
      );
    });

    it('opens on the cover when the address names no page, and says where it is', async () => {
      const { restsOn, keys, said, act } = await draw();
      await restsOn('cover');

      expect(keys()).toEqual(['cover']);
      expect(said('.nv-chrome--live .nv-pos')).toBe('Page 1 of 15');
      expect(said('[role="status"]')).toBe('Page 1 of 15, cover');
      expect(act('back')).toBeNull();
      expect(act('go')).not.toBeNull();
    });

    it('opens on the page the address names', async () => {
      const { restsOn, said } = await draw({ page: 'comments-2' });
      await restsOn('comments-2');

      expect(said('.nv-chrome--live .nv-pos')).toBe('Page 11 of 15');
    });

    it('opens on the cover for a page the report does not have, and writes that in the address', async () => {
      const { restsOn, host } = await draw({ page: 'comments-99' });
      await restsOn('cover');

      expect(host.changes).toEqual(['cover']);
    });

    it('draws the deck of the report it is given, however short', async () => {
      const { restsOn, said, host, drawn } = await draw();
      await restsOn('cover');

      host.report.set(NEUE_REPORTS.nothingToShow);
      drawn.detectChanges();
      await restsOn('cover');

      expect(said('.nv-chrome--live .nv-pos')).toBe('Page 1 of 3');
    });
  });

  describe('moving', () => {
    it('walks every page of the deck with the right arrow, writing each in the address', async () => {
      const { restsOn, press, host } = await draw();
      await restsOn('cover');

      for (const key of KEYS.slice(1)) {
        press('ArrowRight');
        await restsOn(key);
      }

      expect(host.changes).toEqual(KEYS.slice(1));
    });

    it('goes back with the left arrow, and nowhere before the cover', async () => {
      const { restsOn, press, host } = await draw({ page: 'how-to-read' });
      await restsOn('how-to-read');

      press('ArrowLeft');
      await restsOn('cover');
      press('ArrowLeft');
      await restsOn('cover');

      expect(host.changes).toEqual(['cover']);
    });

    it('goes to the first and the last page with Home and End', async () => {
      const { restsOn, press } = await draw({ page: 'overall' });
      await restsOn('overall');

      press('End');
      await restsOn('closing');
      press('Home');
      await restsOn('cover');
    });

    it('goes forward from the last page to the first, as Restart', async () => {
      const { restsOn, act, said } = await draw({ page: 'closing' });
      await restsOn('closing');

      expect(said('.nv-chrome--live [data-act="go"]')).toBe('Restart');
      act('go')?.click();
      await restsOn('cover');
    });

    it('goes to the page of a tick, and gives its title the focus', async () => {
      const { restsOn, tick, dialog } = await draw();
      await restsOn('cover');

      tick(8)?.click();
      await restsOn('standouts');

      expect(document.activeElement).toBe(
        dialog.querySelector('#nv-t-standouts'),
      );
    });

    it('follows the address when it changes under the stage', async () => {
      const { restsOn, host, drawn } = await draw({ echo: true });
      await restsOn('cover');

      host.page.set('section-2');
      drawn.detectChanges();
      await restsOn('section-2');
    });

    it('lets a scene ask for a page by its key', async () => {
      const { restsOn, dialog } = await draw({ loaders: { cover: probe } });
      await restsOn('cover');

      dialog.querySelector<HTMLElement>('.probe-to-overall')?.click();
      await restsOn('overall');
    });

    it('shows a page that could not be loaded as one, and stays open', async () => {
      const { restsOn, said, dialog } = await draw({
        page: 'standouts',
        loaders: { standouts: () => Promise.reject(new Error('no chunk')) },
      });
      await restsOn('standouts');

      expect(dialog.open).toBe(true);
      expect(said('section.nv-scene')).toContain(
        'This page could not be loaded',
      );
    });
  });

  describe('closing', () => {
    it('closes on Escape: says so once and frees the page under it', async () => {
      const { restsOn, press, host, drawn } = await draw();
      await restsOn('cover');
      expect(document.documentElement.classList.contains('nv-open')).toBe(true);

      press('Escape');
      await bench.idle(drawn);

      expect(host.closed).toEqual(['closed']);
    });

    it('closes from its Close control', async () => {
      const { restsOn, act, host, drawn } = await draw();
      await restsOn('cover');

      act('close')?.click();
      await bench.idle(drawn);

      expect(host.closed).toEqual(['closed']);
    });
  });

  describe('the story', () => {
    it('plays and pauses from P and from its control, on a page that holds', async () => {
      const { restsOn, press, act, drawn } = await draw({ engine: 'reel' });
      await restsOn('cover');
      const pressed = () => act('play')?.getAttribute('aria-pressed');

      expect(pressed()).toBe('false');
      press('p');
      drawn.detectChanges();
      expect(pressed()).toBe('true');
      act('play')?.click();
      drawn.detectChanges();
      expect(pressed()).toBe('false');
    });

    it('opens the Pages menu from its control and closes it on Escape, the stage staying open', async () => {
      const { restsOn, press, act, drawn, dialog } = await draw();
      await restsOn('cover');

      act('pages')?.click();
      drawn.detectChanges();
      expect(dialog.querySelector('.nv-pages')).not.toBeNull();
      press('Escape');
      drawn.detectChanges();
      expect(dialog.querySelector('.nv-pages')).toBeNull();
      expect(dialog.open).toBe(true);
    });
  });

  describe('with motion reduced', () => {
    it('offers no Play and still walks the pages', async () => {
      reduce();
      const { restsOn, press, act } = await draw();
      await restsOn('cover');

      expect(act('play')).toBeNull();
      press('ArrowRight');
      await restsOn('how-to-read');
    });
  });
});
