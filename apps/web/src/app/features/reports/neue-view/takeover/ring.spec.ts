import { deckOf } from '../deck/deck-of';
import { NEUE_REPORTS } from '../testing/neue-reports';
import { atBar, atRest, measureRing, ringAngles } from './ring';

/** The deck of the seeded shape: fifteen pages in six chapters. */
const DECK = deckOf(NEUE_REPORTS.full);
const PAGES = DECK.entries.length;

describe('the ring of ticks', () => {
  const ticks = ringAngles(DECK.chapters);

  it('holds one tick for each page of the deck, in order, each in its chapter', () => {
    expect(ticks).toHaveLength(PAGES);
    expect(ticks.map(({ index }) => index)).toEqual(
      DECK.entries.map(({ index }) => index),
    );
    expect(ticks.map(({ chapter }) => chapter)).toEqual(
      DECK.entries.map(({ chapter }) => chapter),
    );
  });

  it('leaves a gap of 5 degrees between two chapters, and steps evenly inside one', () => {
    const step = (360 - 5 * DECK.chapters.length) / PAGES;
    const whole = (degrees: number): number =>
      degrees < 0 ? degrees + 360 : degrees;

    expect(ticks[0].degrees).toBeCloseTo(2.5 + step / 2, 2);
    ticks.slice(1).forEach((tick, at) => {
      const before = ticks[at];
      const apart = whole(tick.degrees) - whole(before.degrees);

      expect(apart).toBeCloseTo(
        tick.chapter === before.chapter ? step : step + 5,
        1,
      );
    });
    // The last tick stops half a step and half a gap short of the top.
    expect(whole(ticks[PAGES - 1].degrees)).toBeCloseTo(
      360 - 2.5 - step / 2,
      2,
    );
  });

  it('writes an angle above 180 degrees as a negative one, to two places', () => {
    expect(ticks.every(({ degrees }) => degrees > -180 && degrees <= 180)).toBe(
      true,
    );
    expect(ticks.some(({ degrees }) => degrees < 0)).toBe(true);
    expect(
      ticks.every(({ degrees }) => Number(degrees.toFixed(2)) === degrees),
    ).toBe(true);
    // The ring turns once: the angles rise to the bottom, then rise again from below it.
    const turn = ticks.findIndex(({ degrees }) => degrees < 0);
    expect(turn).toBeGreaterThan(0);
    expect(ticks.slice(0, turn).every(({ degrees }) => degrees > 0)).toBe(true);
    expect(ticks.slice(turn).every(({ degrees }) => degrees < 0)).toBe(true);
  });

  it('takes another gap when it is given one', () => {
    const [first] = ringAngles(DECK.chapters, 0);

    expect(first.degrees).toBeCloseTo(360 / PAGES / 2, 2);
  });

  it('says where a tick rests on the ring, and where it stands as a bar of the strip', () => {
    expect(atRest(-12.5, 90)).toBe(
      'translate(0px, 0px) rotate(-12.5deg) translateY(-90px) scale(1, 1)',
    );
    expect(
      atBar(
        {
          left: 100,
          top: 14,
          bottom: 18,
          width: 24,
          height: 4,
          cx: 112,
          cy: 16,
        },
        { cx: 1000, cy: 400, radius: 90, length: 12, ticks: [] },
      ),
    ).toBe(
      'translate(-888px, -384px) rotate(0deg) translateY(0px) scale(12, 0.3333333333333333)',
    );
  });

  it('measures a ring from its box and its ticks: the centre, the reach of 45 per cent of its width, each tick with its angle', () => {
    const ring = document.createElement('div');
    ring.innerHTML = [
      '<i class="nv-ring__t" data-i="0" data-g="0" style="--nv-a: 4.31deg"></i>',
      '<i class="nv-ring__t" data-i="1" data-g="1" style="--nv-a: -170.5deg"></i>',
    ].join('');
    Object.defineProperty(ring, 'clientWidth', { value: 200 });
    ring.getBoundingClientRect = () => new DOMRect(900, 300, 200, 200);
    Object.defineProperty(ring.children[0], 'offsetHeight', { value: 12 });

    const box = measureRing(ring);

    expect(box).toMatchObject({ cx: 1000, cy: 400, radius: 90, length: 12 });
    expect(
      box.ticks.map(({ index, chapter, degrees }) => ({
        index,
        chapter,
        degrees,
      })),
    ).toEqual([
      { index: 0, chapter: 0, degrees: 4.31 },
      { index: 1, chapter: 1, degrees: -170.5 },
    ]);
    expect(box.ticks[1].el).toBe(ring.children[1]);
  });
});
