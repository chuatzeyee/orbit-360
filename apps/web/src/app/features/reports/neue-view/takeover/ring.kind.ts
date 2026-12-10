// The ring's entrance on the last page: the strip's own ticks come down into it, each
// from the bar of its page. On the splash
// the ring is the takeover's to play.
import type { Bar, Kind } from '../engine/engine.contract';
import { SHOW } from '../engine/kinds/base';
import { type RingBox, atBar, atRest, measureRing } from './ring';

interface Measured {
  readonly box: RingBox;
  /** The bar of each tick's page in the strip; null where the strip is not on stage. */
  readonly bars: readonly (Bar | null)[];
}

export const RING: Kind = {
  measure(el, ctx): Measured {
    const box = measureRing(el);
    return { box, bars: box.ticks.map(({ index }) => ctx.tickBar(index)) };
  },
  plan(el, at, ctx, measured) {
    const { box, bars } = measured as Measured;
    const { t } = ctx;
    const start = Math.max(at, ctx.clear);
    const each = t.step / 4;
    if (bars.length === 0 || bars.some((bar) => bar === null)) {
      // No strip to come down from: the ring arrives whole.
      ctx.raw(el, SHOW, { duration: t.long, delay: start });
      return start + t.long;
    }
    box.ticks.forEach((tick, i) => {
      const bar = bars[i];
      if (bar) {
        ctx.raw(
          tick.el,
          [
            { transform: atBar(bar, box) },
            { transform: atRest(tick.degrees, box.radius) },
          ],
          { duration: t.stage, delay: start + i * each, easing: t.travel },
        );
      }
    });
    return start + box.ticks.length * each + t.stage;
  },
};
