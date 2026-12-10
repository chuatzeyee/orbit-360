import type { Bar } from '../engine/engine.contract';
import { TOKENS, recordingContext } from '../testing/scene.testing';
import { atBar, atRest } from './ring';
import { RING } from './ring.kind';

/** A ring of three ticks, 200 wide at (900, 300), its ticks 12 long. */
function ringOf(): HTMLElement {
  const ring = document.createElement('div');
  ring.innerHTML = [10, 130, -110]
    .map(
      (degrees, i) =>
        `<i class="nv-ring__t" data-i="${i}" data-g="0" style="--nv-a: ${degrees}deg"></i>`,
    )
    .join('');
  Object.defineProperty(ring, 'clientWidth', { value: 200 });
  ring.getBoundingClientRect = () => new DOMRect(900, 300, 200, 200);
  Object.defineProperty(ring.children[0], 'offsetHeight', { value: 12 });
  return ring;
}

const barAt = (i: number): Bar => ({
  left: 80 + i * 30,
  top: 14,
  bottom: 18,
  width: 24,
  height: 4,
  cx: 92 + i * 30,
  cy: 16,
});

describe("the ring's entrance on the last page", () => {
  it("flies every tick down from its page's bar of the strip to its place on the ring, 14 ms apart, once the field has covered the stage", () => {
    const ring = ringOf();
    const ctx = recordingContext({ clear: 500, tickBar: barAt });
    const measured = RING.measure?.(ring, ctx);

    const end = RING.plan(ring, 112, ctx, measured);

    const box = { cx: 1000, cy: 400, radius: 90, length: 12, ticks: [] };
    expect(ctx.queued).toHaveLength(3);
    ctx.queued.forEach((queued, i) => {
      expect(queued.el).toBe(ring.children[i]);
      expect(queued.frames).toEqual([
        { transform: atBar(barAt(i), box) },
        { transform: atRest([10, 130, -110][i], 90) },
      ]);
      expect(queued.options).toEqual({
        duration: 720,
        delay: 500 + i * 14,
        easing: TOKENS.travel,
      });
    });
    expect(end).toBe(500 + 3 * 14 + 720);
  });

  it('starts at its own order when the field is already clear', () => {
    const ring = ringOf();
    const ctx = recordingContext({ clear: 0, tickBar: barAt });

    const end = RING.plan(ring, 112, ctx, RING.measure?.(ring, ctx));

    expect(ctx.queued[0].options.delay).toBe(112);
    expect(end).toBe(112 + 3 * 14 + 720);
  });

  it('reads the layout in measure alone', () => {
    const ring = ringOf();
    const ctx = recordingContext({ tickBar: barAt });
    const measured = RING.measure?.(ring, ctx);
    const read = vi.fn(() => new DOMRect());
    ring.getBoundingClientRect = read;

    RING.plan(ring, 0, { ...ctx, tickBar: () => null }, measured);

    expect(read).not.toHaveBeenCalled();
    expect(ctx.queued).toHaveLength(3);
  });

  it('fades the ring in whole where no strip is on stage', () => {
    const ring = ringOf();
    const ctx = recordingContext({ clear: 300 });

    const end = RING.plan(ring, 112, ctx, RING.measure?.(ring, ctx));

    expect(ctx.queued).toHaveLength(1);
    expect(ctx.queued[0].el).toBe(ring);
    expect(ctx.queued[0].frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(ctx.queued[0].options).toMatchObject({ duration: 420, delay: 300 });
    expect(end).toBe(300 + 420);
  });
});
