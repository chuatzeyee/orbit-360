import type { Dwell, NeueEngine } from '../engine/engine.contract';
import { StageStory } from './stage-story';

/** A stage with one page on it, and an engine whose holds end when the spec says so. */
function bench(page: { height: number; shown: number; canPlay?: boolean }) {
  const body = document.createElement('div');
  let top = 0;
  Object.defineProperties(body, {
    scrollHeight: { get: () => page.height },
    clientHeight: { get: () => page.shown },
    scrollTop: { get: () => top, set: (value: number) => (top = value) },
  });
  body.scrollBy = ((options: ScrollToOptions) => {
    top = Math.min(page.height - page.shown, top + (options.top ?? 0));
  }) as typeof body.scrollBy;
  const holds: (() => void)[] = [];
  const forward = vi.fn();
  const engine = {
    reduced: () => false,
    dwell: (_run: HTMLElement, _lead: number, ended: () => void): Dwell => {
      holds.push(ended);
      return {
        play: () => undefined,
        pause: () => undefined,
        cancel: () => undefined,
      };
    },
  } as unknown as NeueEngine;
  const story = new StageStory({
    engine: () => engine,
    body: () => body,
    canPlay: () => page.canPlay ?? true,
    run: () => document.createElement('i'),
    menuOpen: () => false,
    forward,
  });
  return {
    story,
    forward,
    holds,
    top: () => top,
    /** The hold on stage runs out. */
    endHold: () => holds.shift()?.(),
  };
}

describe('the story of the stage', () => {
  it('holds a page that fits the stage once, then goes forward', () => {
    const { story, forward, holds, endHold } = bench({
      height: 700,
      shown: 700,
    });
    story.fresh(true);
    story.toggle();
    expect(story.playing()).toBe(true);
    expect(holds).toHaveLength(1);
    endHold();
    expect(forward).toHaveBeenCalledTimes(1);
  });

  it('reads a page that runs on below the stage down to its end by itself, a hold a stretch, before it goes forward', () => {
    const { story, forward, holds, endHold, top } = bench({
      height: 1500,
      shown: 700,
    });
    story.fresh(true);
    story.toggle();
    endHold();
    // Not forward yet: the page was read on, and holds again.
    expect(forward).not.toHaveBeenCalled();
    expect(top()).toBeGreaterThan(0);
    expect(holds).toHaveLength(1);
    endHold();
    expect(top()).toBe(800);
    expect(forward).not.toHaveBeenCalled();
    endHold();
    expect(forward).toHaveBeenCalledTimes(1);
  });

  it('goes forward from a page that will not scroll any further, and never holds it for ever', () => {
    const made = bench({ height: 1500, shown: 700 });
    // A page whose scroller does not move.
    (made.story as unknown as { scrollOn: () => void }).scrollOn = () =>
      undefined;
    made.story.fresh(true);
    made.story.toggle();
    made.endHold();
    made.endHold();
    expect(made.forward).toHaveBeenCalledTimes(1);
  });

  it('does not play on a page that does not hold, and ends when one arrives', () => {
    const page = { height: 700, shown: 700, canPlay: true };
    const { story, holds } = bench(page);
    story.fresh(true);
    story.toggle();
    expect(story.playing()).toBe(true);
    // The closing page arrives: the story is over.
    page.canPlay = false;
    story.fresh(false);
    expect(story.playing()).toBe(false);
    story.toggle();
    expect(story.playing()).toBe(false);
    expect(holds).toHaveLength(1);
  });

  it('says that more lies below until the end of the page is in view', () => {
    const { story } = bench({ height: 1500, shown: 700 });
    story.readMore();
    expect(story.hasMore()).toBe(true);
    story.scrollOn();
    story.scrollOn();
    story.readMore();
    expect(story.hasMore()).toBe(false);
  });
});
