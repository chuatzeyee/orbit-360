import { pairsOf } from './pairs';

const STAGE = { width: 1000, height: 800, bar: 100 };

function place(
  el: Element,
  [left, top, width, height]: readonly [number, number, number, number],
): void {
  el.getBoundingClientRect = () =>
    ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
    }) as DOMRect;
}

function scene(html: string): HTMLElement {
  const el = document.createElement('section');
  el.innerHTML = html;
  document.body.append(el);
  return el;
}

describe('pairsOf', () => {
  afterEach(() => document.body.replaceChildren());

  it('pairs what both scenes hold under one name, from its place in the one to its place in the other', () => {
    const from = scene(
      '<h2 data-carry="t-overall">a</h2><p data-carry="only-here"></p>',
    );
    const to = scene(
      '<h2 data-carry="t-overall">a</h2><p data-carry="only-there"></p>',
    );
    const src = from.querySelector('h2') as HTMLElement;
    const dst = to.querySelector('h2') as HTMLElement;
    place(src, [100, 300, 400, 80]);
    place(dst, [60, 120, 200, 40]);

    expect(pairsOf(from, to, STAGE)).toEqual([
      { src, dst, scale: 0.5, x: -40, y: 140 - 340 },
    ]);
  });

  it('scales by the size of the type where the thing fits by its font', () => {
    const from = scene('<h2 data-carry="name" style="font-size: 64px">a</h2>');
    const to = scene(
      '<h2 data-carry="name" data-fit="font" style="font-size: 24px">a</h2>',
    );
    place(from.querySelector('h2') as Element, [100, 300, 400, 80]);
    place(to.querySelector('h2') as Element, [100, 300, 400, 80]);

    expect(pairsOf(from, to, STAGE)[0].scale).toBeCloseTo(24 / 64);
  });

  it('carries nothing whose place in either scene is off the stage', () => {
    const from = scene(
      '<i data-carry="a"></i><i data-carry="b"></i><i data-carry="c"></i><i data-carry="d"></i><i data-carry="e"></i>',
    );
    const to = scene(
      '<i data-carry="a"></i><i data-carry="b"></i><i data-carry="c"></i><i data-carry="d"></i><i data-carry="e"></i>',
    );
    const on = [100, 300, 40, 40] as const;
    const at = (root: HTMLElement, name: string) =>
      root.querySelector(`[data-carry="${name}"]`) as Element;
    for (const name of ['a', 'b', 'c', 'd', 'e']) {
      place(at(from, name), on);
      place(at(to, name), on);
    }
    // Scrolled under the top bar; below the bottom one; out to the right; not drawn at all.
    place(at(from, 'a'), [100, 40, 40, 40]);
    place(at(to, 'b'), [100, 800 - 100, 40, 40]);
    place(at(to, 'c'), [1000, 300, 40, 40]);
    place(at(from, 'd'), [100, 300, 0, 0]);

    expect(pairsOf(from, to, STAGE).map(({ dst }) => dst)).toEqual([
      at(to, 'e'),
    ]);
  });
});
