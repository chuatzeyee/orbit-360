import type { Bar } from '../../reports/neue-view/engine/engine.contract';
import type { RingBox } from '../../reports/neue-view/takeover/ring';
import {
  FLIGHT,
  FAINT,
  LIES_DOWN_AT,
  flights,
  scrubLength,
  scrubRange,
  scrubShare,
  ticksRead,
} from './ring-scrub';

const bar = (cx: number): Bar => ({
  left: cx - 40,
  top: 10,
  bottom: 14,
  width: 80,
  height: 4,
  cx,
  cy: 12,
});

describe('the ring coming apart into the strip', () => {
  it('starts after a short wait where the ring is high in the window, and later where it is below it', () => {
    const high = scrubRange(450, 900);
    expect(high.from).toBe(36);
    expect(high.to).toBe(324);
    const low = scrubRange(1100, 844);
    expect(low.from).toBeCloseTo(593.6);
    expect(low.to).toBeGreaterThan(low.from + 199);
  });

  it('goes from nothing to all of it across its range, and no further either way', () => {
    const range = { from: 100, to: 300 };
    expect(scrubShare(0, range)).toBe(0);
    expect(scrubShare(200, range)).toBe(0.5);
    expect(scrubShare(900, range)).toBe(1);
  });

  it('lasts one flight and a gap for every tick after the first', () => {
    expect(scrubLength(1)).toBe(FLIGHT.each);
    expect(scrubLength(12)).toBe(FLIGHT.each + 11 * FLIGHT.gap);
  });

  it('flies each tick from its rest to its bar, which by the end stands lower beside the ring by what was scrolled', () => {
    const el = document.createElement('i');
    const box: RingBox = {
      cx: 1000,
      cy: 450,
      radius: 200,
      length: 20,
      ticks: [{ el, index: 0, chapter: 0, degrees: 30 }],
    };
    const [flight] = flights(box, [bar(100)], 300);
    expect(flight.el).toBe(el);
    const [rest, out, over, down] = flight.frames;
    // Whole on the ring, faint from soon after it leaves until the strip's own bar takes its place.
    expect([rest, out, down].map((frame) => frame['opacity'])).toEqual([
      1,
      FAINT,
      FAINT,
    ]);
    expect(rest['transform']).toBe(
      'translate(0px, 0px) rotate(30deg) translateY(-200px) scale(1, 1)',
    );
    // The bar is at 12 in the window; the ring's middle has moved up to 150.
    expect(over['transform']).toBe(
      'translate(-900px, -138px) rotate(0deg) translateY(0px) scale(1, 0.2)',
    );
    expect(over.offset).toBe(LIES_DOWN_AT);
    expect(down['transform']).toBe(
      'translate(-900px, -138px) rotate(0deg) translateY(0px) scale(40, 0.2)',
    );
  });

  it('counts the ticks read from the share of the page read', () => {
    expect(ticksRead(0, 12)).toBe(0);
    expect(ticksRead(0.01, 12)).toBe(1);
    expect(ticksRead(0.5, 12)).toBe(6);
    expect(ticksRead(1, 12)).toBe(12);
  });
});
