import {
  dialFrame,
  dialNeedle,
  dialTicks,
  GROUP_GAP_DEGREES,
} from './dial-geometry';

const angleOf = (tick: { x2: number; y2: number }, centre: number) =>
  (Math.atan2(tick.y2 - centre, tick.x2 - centre) * 180) / Math.PI;

describe('dial geometry', () => {
  it('lays the band ten pixels in, with long ticks on a large dial and short ones on a small', () => {
    expect(dialFrame(240)).toEqual({
      centre: 120,
      outer: 110,
      tickLength: 14,
      ring: 92,
    });
    expect(dialFrame(160)).toEqual({
      centre: 80,
      outer: 70,
      tickLength: 9,
      ring: 57,
    });
  });

  it('draws one tick per form, done ones first within each group', () => {
    const ticks = dialTicks(
      [
        { n: 4, done: 2, tone: 'self' },
        { n: 3, done: 3, tone: 'peer' },
      ],
      240,
    );
    expect(ticks).toHaveLength(7);
    expect(ticks.map((t) => t.on)).toEqual([
      true,
      true,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(ticks.map((t) => t.tone)).toEqual([
      'self',
      'self',
      'self',
      'self',
      'peer',
      'peer',
      'peer',
    ]);
  });

  it('starts at the top and leaves a four degree gap between groups', () => {
    const ticks = dialTicks(
      [
        { n: 2, done: 0, tone: 'self' },
        { n: 2, done: 0, tone: 'peer' },
      ],
      240,
    );
    const step = (360 - GROUP_GAP_DEGREES * 2) / 4;
    const first = angleOf(ticks[0], 120);
    expect(first).toBeCloseTo(-90 + GROUP_GAP_DEGREES / 2 + step / 2, 0);
    // The second group's first tick sits one step plus one gap after the first group's last.
    expect(angleOf(ticks[2], 120) - angleOf(ticks[1], 120)).toBeCloseTo(
      step + GROUP_GAP_DEGREES,
      0,
    );
  });

  it('runs each tick from the inside of the band to its outside', () => {
    const [tick] = dialTicks([{ n: 1, done: 1, tone: 'accent' }], 240);
    const inner = Math.hypot(tick.x1 - 120, tick.y1 - 120);
    const outer = Math.hypot(tick.x2 - 120, tick.y2 - 120);
    expect(inner).toBeCloseTo(96, 0);
    expect(outer).toBeCloseTo(110, 0);
  });

  it('draws nothing for no forms, and skips a group with none', () => {
    expect(dialTicks([], 240)).toEqual([]);
    expect(dialTicks([{ n: 0, done: 0, tone: 'self' }], 240)).toEqual([]);
    const ticks = dialTicks(
      [
        { n: 0, done: 0, tone: 'self' },
        { n: 2, done: 1, tone: 'peer' },
      ],
      240,
    );
    expect(ticks).toHaveLength(2);
    // The empty group leaves no gap: the two ticks share the whole circle less one gap.
    expect(angleOf(ticks[1], 120) - angleOf(ticks[0], 120)).toBeCloseTo(
      (360 - GROUP_GAP_DEGREES) / 2,
      0,
    );
  });

  it('points the needle up at 0, right at a quarter, and keeps it inside the band', () => {
    expect(dialNeedle(240, 0)).toEqual({ x: 120, y: 32 });
    expect(dialNeedle(240, 0.25)).toEqual({ x: 208, y: 120 });
    expect(dialNeedle(240, 2)).toEqual(dialNeedle(240, 1));
  });
});
