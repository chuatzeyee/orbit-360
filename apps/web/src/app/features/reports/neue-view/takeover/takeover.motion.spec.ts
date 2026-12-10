import { deckOf } from '../deck/deck-of';
import { NEUE_REPORTS } from '../testing/neue-reports';
import type { Bar } from '../engine/engine.contract';
import { TOKENS } from '../testing/scene.testing';
import { type RingBox, atBar, atRest, ringAngles } from './ring';
import {
  type SplashParts,
  WHOLE,
  centreOf,
  clipOf,
  fade,
  fold,
  gateOf,
  grow,
  hold,
  measureSplash,
  ringToStrip,
  splashEntrance,
} from './takeover.motion';

/** The deck of the seeded shape: fifteen pages in six chapters. */
const DECK = deckOf(NEUE_REPORTS.full);
const PAGES = DECK.entries.length;

const el = (): HTMLElement => document.createElement('i');

/** The ring of the deck's pages, 200 wide, centred on (1000, 400), its ticks 12 long. */
const ringBox = (): RingBox => ({
  cx: 1000,
  cy: 400,
  radius: 90,
  length: 12,
  ticks: ringAngles(DECK.chapters).map((tick) => ({ ...tick, el: el() })),
});

const parts = (over: Partial<SplashParts> = {}): SplashParts => ({
  ring: ringBox(),
  lit: 'rgb(245, 245, 247)',
  dim: 'rgb(90, 96, 122)',
  words: [el(), el()],
  rows: [el(), el()],
  ...over,
});

const barAt = (i: number): Bar => ({
  left: 80 + i * 30,
  top: 14,
  bottom: 18,
  width: 24,
  height: 4,
  cx: 92 + i * 30,
  cy: 16,
});

describe('the choreography of the takeover', () => {
  describe('the window of the stage', () => {
    it("is the switch's own rectangle, rounded as a control is, inside the viewport", () => {
      expect(
        clipOf(
          { left: 1000, top: 20, right: 1080, bottom: 52 },
          { width: 1440, height: 900 },
          '6px',
        ),
      ).toBe('inset(20px 360px 848px 1000px round 6px)');
      expect(WHOLE).toBe('inset(0px 0px 0px 0px round 0px)');
    });

    it("finds the switch's centre", () => {
      expect(centreOf({ left: 1000, top: 20, width: 80, height: 32 })).toEqual({
        x: 1040,
        y: 36,
      });
    });
  });

  it('beat 1: the stage grows out of the switch over the way back, on the travelling curve', () => {
    const stage = el();
    const clip = 'inset(20px 360px 848px 1000px round 6px)';

    expect(grow(stage, clip, TOKENS)).toEqual({
      el: stage,
      frames: { clipPath: [clip, WHOLE] },
      options: { duration: 600, easing: TOKENS.travel },
    });
  });

  describe('beat 2: the entrance of the splash', () => {
    const origin = { x: 1040, y: 36 };

    it('flies the ticks from the centre of the switch into the ring, 14 ms apart, each over one line', () => {
      const given = parts();
      const { steps } = splashEntrance(given, TOKENS, origin, 8);
      const flights = steps.filter(
        ({ frames }) => Array.isArray(frames) && 'opacity' in frames[0],
      );
      const ticks = flights.filter(({ el: on }) =>
        given.ring.ticks.some((tick) => tick.el === on),
      );

      expect(ticks).toHaveLength(PAGES);
      ticks.forEach((flight, i) => {
        const tick = given.ring.ticks[i];

        expect(flight.el).toBe(tick.el);
        expect(flight.frames).toEqual([
          {
            opacity: 0,
            transform:
              'translate(40px, -364px) rotate(0deg) translateY(0px) scale(1, 0.4)',
          },
          { opacity: 1, transform: atRest(tick.degrees, 90) },
        ]);
        expect(flight.options).toEqual({
          duration: 640,
          delay: 56 + i * 14,
          fill: 'backwards',
          easing: TOKENS.arrive,
        });
      });
    });

    it('lights the ring chapter by chapter, a step and a half apart, once most of the ticks have left', () => {
      const given = parts();
      const { steps } = splashEntrance(given, TOKENS, origin, 8);
      const lights = steps.filter(
        ({ frames }) =>
          frames !== null &&
          !Array.isArray(frames) &&
          'backgroundColor' in frames,
      );
      const fillAt = 56 + PAGES * 14 * 0.6;

      expect(lights).toHaveLength(PAGES);
      lights.forEach((light, i) => {
        const tick = given.ring.ticks[i];

        expect(light.el).toBe(tick.el);
        expect(light.frames).toEqual({
          backgroundColor: ['rgb(90, 96, 122)', 'rgb(245, 245, 247)'],
        });
        expect(light.options.duration).toBe(220);
        expect(light.options.delay).toBeCloseTo(fillAt + tick.chapter * 84, 6);
        expect(light.options.fill).toBe('backwards');
      });
    });

    it('raises the name a word at a time at order 5, the cycle at 7 and the report at 8', () => {
      const given = parts();
      const { steps } = splashEntrance(given, TOKENS, origin, 8);
      const on = (target: Element) =>
        steps.filter((step) => step.el === target);

      given.words.forEach((word, i) => {
        expect(on(word)).toEqual([
          {
            el: word,
            frames: [{ transform: 'translateY(140%)' }, { transform: 'none' }],
            options: {
              duration: 640,
              delay: 5 * 56 + i * 56,
              fill: 'backwards',
              easing: TOKENS.arrive,
            },
          },
        ]);
      });
      given.rows.forEach((row, i) => {
        expect(on(row)).toEqual([
          {
            el: row,
            frames: [
              { opacity: 0, transform: 'translateY(16px)' },
              { opacity: 1, transform: 'none' },
            ],
            options: {
              duration: 420,
              delay: (7 + i) * 56,
              fill: 'backwards',
              easing: TOKENS.arrive,
            },
          },
        ]);
      });
    });

    it('ends when the last chapter has lit, by the count of chapters it is given', () => {
      const fillAt = 56 + PAGES * 14 * 0.6;

      expect(splashEntrance(parts(), TOKENS, origin, 12).end).toBeCloseTo(
        fillAt + 11 * 84 + 220,
        6,
      );
      expect(splashEntrance(parts(), TOKENS, origin, 3).end).toBeCloseTo(
        // With few chapters the name is the last thing to arrive.
        5 * 56 + 2 * 56 + 640,
        6,
      );
    });

    it('lets the ticks appear where they rest when there is no switch to fly from', () => {
      const given = parts();
      const { steps } = splashEntrance(given, TOKENS, null, 8);
      const first = steps.find(({ el: on }) => on === given.ring.ticks[0].el);

      expect(first?.frames).toEqual([
        { opacity: 0, transform: atRest(given.ring.ticks[0].degrees, 90) },
        { opacity: 1, transform: atRest(given.ring.ticks[0].degrees, 90) },
      ]);
    });

    it('reads what it moves from the splash: the ring, its two colours, the words of the name and the rows under it', () => {
      const section = document.createElement('section');
      section.innerHTML = `
        <p class="nv-title"><span class="nv-w"><span class="nv-w__i">Ben</span></span> <span class="nv-w"><span class="nv-w__i">Tan</span></span></p>
        <dl class="nv-meta"><div><dt>Cycle</dt><dd>One</dd></div><div><dt>Report</dt><dd>Two</dd></div></dl>
        <div class="nv-ring" style="color: rgb(1, 2, 3); --nv-line-2: rgb(4, 5, 6)"><i class="nv-ring__t" data-i="0" data-g="0" style="--nv-a: 4.31deg"></i></div>`;
      document.body.append(section);

      const read = measureSplash(section);
      section.remove();

      expect(read?.ring.ticks).toHaveLength(1);
      expect(read?.lit).toBe('rgb(1, 2, 3)');
      expect(read?.dim).toBe('rgb(4, 5, 6)');
      expect(read?.words.map((word) => word.textContent)).toEqual([
        'Ben',
        'Tan',
      ]);
      expect(read?.rows).toHaveLength(2);
      expect(measureSplash(document.createElement('section'))).toBeNull();
    });
  });

  it('waits on the timeline of the document, on the splash itself, and moves nothing', () => {
    const section = el();

    expect(hold(section, 1230.8)).toEqual({
      el: section,
      frames: null,
      options: { duration: 1230.8 },
    });
  });

  describe('beat 3: the ring comes apart into the strip', () => {
    it("flies every tick to its own page's bar, 4 ms apart, all landing with the way back", () => {
      const box = ringBox();
      const steps = ringToStrip(box, { t: TOKENS, tickBar: barAt });

      expect(steps).toHaveLength(PAGES);
      steps.forEach((step, i) => {
        const tick = box.ticks[i];

        expect(step.el).toBe(tick.el);
        expect(step.frames).toEqual({
          transform: [atRest(tick.degrees, 90), atBar(barAt(tick.index), box)],
        });
        expect(step.options).toEqual({
          duration: 600 - (PAGES - 1) * 4,
          delay: i * 4,
          easing: TOKENS.travel,
          fill: 'both',
        });
      });
    });

    it('leaves a tick whose page has no bar where it rests', () => {
      const box = ringBox();
      const steps = ringToStrip(box, {
        t: TOKENS,
        tickBar: (i) => (i === 3 ? null : barAt(i)),
      });

      expect(steps).toHaveLength(PAGES - 1);
      expect(steps.some(({ el: on }) => on === box.ticks[3].el)).toBe(false);
      expect(ringToStrip(box, { t: TOKENS, tickBar: () => null })).toEqual([]);
    });

    it('lasts no longer than a move with every pair it may stagger', () => {
      expect(gateOf(TOKENS)).toBe(720 + 6 * 14);
    });
  });

  describe('the way back', () => {
    it('takes the scene to ink in one press, then draws the ink back into the switch', () => {
      const stage = el();
      const ink = el();
      const clip = 'inset(20px 360px 848px 1000px round 6px)';

      expect(fold(stage, ink, clip, TOKENS)).toEqual([
        {
          el: ink,
          frames: [{ opacity: 0 }, { opacity: 1 }],
          options: { duration: 120, fill: 'forwards' },
        },
        {
          el: stage,
          frames: { clipPath: [WHOLE, clip] },
          options: {
            delay: 120,
            duration: 600 - 120,
            easing: TOKENS.travel,
            fill: 'forwards',
          },
        },
      ]);
    });

    it('draws the ink back all the same where the stage has no ink layer', () => {
      const stage = el();

      expect(
        fold(stage, null, 'inset(1px 2px 3px 4px round 6px)', TOKENS),
      ).toHaveLength(1);
    });
  });

  it('fades the stage in, and out to stay, where nothing else may move', () => {
    const stage = el();

    expect(fade(stage, TOKENS, false)).toEqual({
      el: stage,
      frames: [{ opacity: 0 }, { opacity: 1 }],
      options: { duration: 180 },
    });
    expect(fade(stage, TOKENS, true)).toEqual({
      el: stage,
      frames: [{ opacity: 1 }, { opacity: 0 }],
      options: { duration: 180, fill: 'forwards' },
    });
  });
});
