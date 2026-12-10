import {
  type AnimateStandIn,
  standInForAnimate,
} from '../testing/animate.stand-in';
import { after } from './after';
import { DEFAULT_TOKENS } from './tokens';

describe('after', () => {
  let animate: AnimateStandIn | null = null;

  afterEach(() => {
    animate?.restore();
    animate = null;
  });

  it('runs once on the timeline of the document, and not at all once cancelled', () => {
    animate = standInForAnimate();
    const ran = vi.fn();
    const dropped = vi.fn();

    after(DEFAULT_TOKENS.step, ran);
    after(DEFAULT_TOKENS.step, dropped).cancel();
    animate.finishAll();
    animate.finishAll();

    expect(ran).toHaveBeenCalledTimes(1);
    expect(dropped).not.toHaveBeenCalled();
    expect(animate.calls.map(({ options }) => options.duration)).toEqual([
      DEFAULT_TOKENS.step,
      DEFAULT_TOKENS.step,
    ]);
  });

  it('waits by the clock where the document has no timeline', () => {
    vi.useFakeTimers();
    try {
      const ran = vi.fn();
      const dropped = vi.fn();

      after(DEFAULT_TOKENS.step, ran);
      after(DEFAULT_TOKENS.step, dropped).cancel();
      vi.advanceTimersByTime(DEFAULT_TOKENS.step);

      expect(ran).toHaveBeenCalledTimes(1);
      expect(dropped).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
