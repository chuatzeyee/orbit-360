import { TOKENS, recordingContext } from '../../testing/scene.testing';
import { BASE_KINDS, dashFrames, pathLength } from './base';

const AT = 100;
const RISE = [
  { opacity: 0, transform: 'translateY(16px)' },
  { opacity: 1, transform: 'none' },
];
const SHOWN = [{ opacity: 0 }, { opacity: 1 }];

function el(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host.firstElementChild as HTMLElement;
}

/** A path that says how long it is, as a browser's does. */
function path(length: number): string {
  return `<path class="nv-d" data-length="${length}"></path>`;
}

function withLengths(root: HTMLElement): HTMLElement {
  root.querySelectorAll<SVGPathElement>('[data-length]').forEach((d) => {
    d.getTotalLength = () => Number(d.dataset['length']);
  });
  return root;
}

describe('the base kinds', () => {
  it('holds the six entrances every scene may name', () => {
    expect(Object.keys(BASE_KINDS).sort()).toEqual(
      ['draw', 'fade', 'rise', 'rule', 'ticks', 'words'].sort(),
    );
  });

  it('rise: one animation of a long beat, from below', () => {
    const ctx = recordingContext();
    const target = el('<p></p>');

    const end = BASE_KINDS['rise'].plan(target, AT, ctx, undefined);

    expect(end).toBe(AT + 420);
    expect(ctx.queued).toEqual([
      {
        el: target,
        frames: RISE,
        options: {
          fill: 'backwards',
          easing: TOKENS.arrive,
          duration: 420,
          delay: AT,
        },
      },
    ]);
  });

  it('fade: one animation of a long beat, of opacity alone', () => {
    const ctx = recordingContext();
    const target = el('<p></p>');

    const end = BASE_KINDS['fade'].plan(target, AT, ctx, undefined);

    expect(end).toBe(AT + 420);
    expect(ctx.queued).toHaveLength(1);
    expect(ctx.queued[0].frames).toEqual(SHOWN);
    expect(ctx.queued[0].options).toMatchObject({ duration: 420, delay: AT });
  });

  it('rule: drawn out from nothing along its length, on the travel curve', () => {
    const ctx = recordingContext();
    const target = el('<hr />');

    const end = BASE_KINDS['rule'].plan(target, AT, ctx, undefined);

    expect(end).toBe(AT + 640);
    expect(ctx.queued).toHaveLength(1);
    expect(ctx.queued[0].frames).toEqual([
      { transform: 'scaleX(0)' },
      { transform: 'none' },
    ]);
    expect(ctx.queued[0].options).toMatchObject({
      duration: 640,
      delay: AT,
      easing: TOKENS.travel,
    });
  });

  it('words: each word rises through its window, a step after the one before', () => {
    const ctx = recordingContext();
    const title = el(
      '<h2><span class="nv-w"><span class="nv-w__i">a</span></span> <span class="nv-w"><span class="nv-w__i">b</span></span> <span class="nv-w"><span class="nv-w__i">c</span></span></h2>',
    );

    const end = BASE_KINDS['words'].plan(title, AT, ctx, undefined);

    expect(end).toBe(AT + 3 * 56 + 640);
    expect(ctx.queued.map(({ el: word }) => word)).toEqual(
      Array.from(title.querySelectorAll('.nv-w__i')),
    );
    expect(ctx.queued.map(({ options }) => options.delay)).toEqual([
      AT,
      AT + 56,
      AT + 112,
    ]);
    for (const { frames, options } of ctx.queued) {
      expect(frames).toEqual([
        { transform: 'translateY(140%)' },
        { transform: 'none' },
      ]);
      expect(options.duration).toBe(640);
    }
  });

  it('words: a long title shares what is left of its budget between its words, so that the last starts on time', () => {
    const ctx = recordingContext();
    const title = el(
      `<h2>${'<span class="nv-w"><span class="nv-w__i">a</span></span> '.repeat(9)}</h2>`,
    );
    // The budget is five sixths of the stage's crossing: 600 of 720.
    const start = 400;

    const end = BASE_KINDS['words'].plan(title, start, ctx, undefined);

    expect(ctx.queued.map(({ options }) => options.delay)).toEqual([
      400, 425, 450, 475, 500, 525, 550, 575, 600,
    ]);
    expect(end).toBe(start + 9 * 25 + 640);
  });

  it('words: a title of few words keeps a step between them, well inside its budget', () => {
    const ctx = recordingContext();
    const title = el(
      `<h2>${'<span class="nv-w"><span class="nv-w__i">a</span></span> '.repeat(5)}</h2>`,
    );

    BASE_KINDS['words'].plan(title, 323, ctx, undefined);

    expect(ctx.queued.map(({ options }) => options.delay)).toEqual([
      323, 379, 435, 491, 547,
    ]);
  });

  it('words: a title that starts after its budget rises whole', () => {
    const ctx = recordingContext();
    const title = el(
      `<h2>${'<span class="nv-w"><span class="nv-w__i">a</span></span> '.repeat(3)}</h2>`,
    );

    BASE_KINDS['words'].plan(title, 650, ctx, undefined);

    expect(ctx.queued.map(({ options }) => options.delay)).toEqual([
      650, 650, 650,
    ]);
  });

  it('words: a title that is being carried in queues nothing', () => {
    const ctx = recordingContext({ carried: () => true });
    const title = el('<h2><span class="nv-w__i">a</span></h2>');

    expect(BASE_KINDS['words'].plan(title, AT, ctx, undefined)).toBe(AT);
    expect(ctx.queued).toEqual([]);
  });

  it('ticks: a few land half a step apart', () => {
    const ctx = recordingContext();
    const strip = el(`<span>${'<i></i>'.repeat(5)}</span>`);

    const end = BASE_KINDS['ticks'].plan(strip, AT, ctx, undefined);

    expect(ctx.queued.map(({ options }) => options.delay)).toEqual(
      [0, 1, 2, 3, 4].map((i) => AT + i * 28),
    );
    expect(ctx.queued.every(({ options }) => options.duration === 220)).toBe(
      true,
    );
    expect(ctx.queued[0].frames).toEqual([
      { opacity: 0, transform: 'scaleY(0.4)' },
      { opacity: 1, transform: 'none' },
    ]);
    expect(end).toBe(AT + 5 * 28 + 220);
  });

  it('ticks: many share six steps between them', () => {
    const ctx = recordingContext();
    const strip = el(`<span>${'<i></i>'.repeat(91)}</span>`);
    const each = (6 * 56) / 91;

    BASE_KINDS['ticks'].plan(strip, AT, ctx, undefined);

    expect(ctx.queued).toHaveLength(91);
    ctx.queued.forEach(({ options }, i) =>
      expect(options.delay).toBeCloseTo(AT + i * each, 6),
    );
  });

  it('draw: measures the length of each path that can say it', () => {
    const mark = withLengths(
      el(`<svg>${path(40)}<path class="nv-d"></path>${path(12.5)}</svg>`),
    );

    expect(BASE_KINDS['draw'].measure?.(mark, recordingContext())).toEqual([
      40,
      null,
      12.5,
    ]);
  });

  it('draw: each measured path is drawn along its length, half a step after the one before', () => {
    const ctx = recordingContext();
    const mark = withLengths(
      el(`<svg>${path(40)}<path class="nv-d"></path>${path(12.5)}</svg>`),
    );
    const paths = Array.from(mark.querySelectorAll('.nv-d'));
    const draw = BASE_KINDS['draw'];

    const end = draw.plan(mark, AT, ctx, draw.measure?.(mark, ctx));

    expect(end).toBe(AT + 3 * 28 + 640);
    expect(ctx.queued.map(({ el: d }) => d)).toEqual([paths[0], paths[2]]);
    expect(ctx.queued[0].frames).toEqual([
      { strokeDasharray: 40, strokeDashoffset: 40 },
      { strokeDasharray: 40, strokeDashoffset: 0 },
    ]);
    expect(ctx.queued[0].options).toMatchObject({
      duration: 640,
      delay: AT,
      easing: TOKENS.travel,
    });
    expect(ctx.queued[1].options.delay).toBe(AT + 2 * 28);
  });

  it('draw: a mark that is being carried in queues nothing', () => {
    const ctx = recordingContext({ carried: () => true });
    const mark = withLengths(el(`<svg>${path(40)}</svg>`));

    expect(BASE_KINDS['draw'].plan(mark, AT, ctx, [40])).toBe(AT);
    expect(ctx.queued).toEqual([]);
  });

  it('reads no length where a path cannot say it, and scales it where its stroke does not scale', () => {
    const plain = document.createElement('i');
    expect(pathLength(plain)).toBeNull();

    const scaled = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'path',
    );
    scaled.getTotalLength = () => 10;
    scaled.getScreenCTM = () => ({ a: 3 }) as DOMMatrix;
    scaled.style.setProperty('vector-effect', 'non-scaling-stroke');
    document.body.append(scaled);
    try {
      expect(pathLength(scaled)).toBe(30);
    } finally {
      scaled.remove();
    }
    expect(dashFrames(7)).toEqual([
      { strokeDasharray: 7, strokeDashoffset: 7 },
      { strokeDasharray: 7, strokeDashoffset: 0 },
    ]);
  });
});
