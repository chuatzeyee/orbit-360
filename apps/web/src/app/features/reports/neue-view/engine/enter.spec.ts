import { TOKENS } from '../testing/scene.testing';
import { countText, countsOf, planEntrance, spread } from './enter';
import { curve } from './tokens';

const arrive = curve(TOKENS.arrive);
const NONE: ReadonlySet<Element> = new Set();

function el(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host.firstElementChild as HTMLElement;
}

describe('spread', () => {
  const tree = () =>
    el(
      '<div id="a"><p id="b"><b id="c"></b><i id="d"></i></p><p id="e"></p></div>',
    );
  const ids = (found: readonly Element[]) => found.map(({ id }) => id);

  it('is the element itself when nothing is carried, or nothing of it', () => {
    const root = tree();
    const other = document.createElement('p');

    expect(spread(root, NONE)).toEqual([root]);
    expect(spread(root, new Set([other]))).toEqual([root]);
  });

  it('is nothing when the element is carried, or stands inside what is', () => {
    const root = tree();
    const b = root.querySelector('#b') as Element;
    const c = root.querySelector('#c') as Element;

    expect(spread(b, new Set([b]))).toEqual([]);
    expect(spread(c, new Set([b]))).toEqual([]);
  });

  it('is its parts without the carried ones when something inside it is carried', () => {
    const root = tree();
    const c = root.querySelector('#c') as Element;

    expect(ids(spread(root, new Set([c])))).toEqual(['d', 'e']);
  });
});

describe('countText', () => {
  it('starts at nought with the decimals of the text, and ends on its figure', () => {
    expect(countText('8.3', 0, arrive)).toBe('0.0');
    expect(countText('8.3', 1, arrive)).toBe('8.3');
    expect(countText('8.30', 0, arrive)).toBe('0.00');
  });

  it('gives a whole number no decimal point on its way', () => {
    const half = countText('10', 0.5, arrive);

    expect(half).toMatch(/^\d+$/);
    expect(Number(half)).toBeGreaterThan(0);
    expect(Number(half)).toBeLessThanOrEqual(10);
  });
});

describe('countsOf', () => {
  it('starts a figure one step after its order', () => {
    const scene = el(
      '<section><div data-o="3"><b data-count="8.3">8.3</b></div><b data-count="10">10</b></section>',
    );

    expect(
      countsOf(scene, 100, NONE, TOKENS).map(({ text, at }) => [text, at]),
    ).toEqual([
      ['8.3', 100 + 3 * 56 + 56],
      ['10', 100 + 56],
    ]);
  });

  it('starts a figure of a table of rows with its row, half a step after the row before', () => {
    const scene = el(
      `<section><table><tbody data-in="rows" data-o="2">${[1, 2, 3]
        .map((n) => `<tr><td><b data-count="${n}.5">${n}.5</b></td></tr>`)
        .join('')}</tbody></table></section>`,
    );

    expect(countsOf(scene, 100, NONE, TOKENS).map(({ at }) => at)).toEqual([
      100 + 2 * 56,
      100 + 2 * 56 + 28,
      100 + 2 * 56 + 56,
    ]);
  });

  it('counts nothing inside what is being carried in', () => {
    const scene = el(
      '<section><p id="held"><b data-count="4">4</b></p><b data-count="5">5</b></section>',
    );
    const held = scene.querySelector('#held') as Element;

    expect(
      countsOf(scene, 0, new Set([held]), TOKENS).map(({ text }) => text),
    ).toEqual(['5']);
  });
});

describe('what a block asks of its own entrance', () => {
  const env = {
    t: TOKENS,
    arrive: curve(TOKENS.arrive),
    travel: curve(TOKENS.travel),
    tickBar: () => null,
    after: () => ({ cancel: () => undefined }),
    unknown: () => undefined,
  };

  it('starts a part later by the delay of its block, and ends no sooner than the length it asks', () => {
    const plain = el(
      '<section><div data-o="1"><p data-in="rise">a</p></div></section>',
    );
    const asked = el(
      '<section><div data-o="1" data-delay="300" data-dur="2000"><p data-in="rise">a</p></div></section>',
    );

    const before = planEntrance(plain, { kinds: {}, base: 100 }, env).end;
    const after = planEntrance(asked, { kinds: {}, base: 100 }, env).end;

    expect(before).toBe(100 + TOKENS.step + TOKENS.long);
    expect(after).toBe(100 + TOKENS.step + 300 + 2000);
  });

  it('plays a part for the length its block asks', () => {
    const scene = el(
      '<section><div data-dur="900"><p data-in="fade">a</p></div></section>',
    );
    const part = scene.querySelector('p') as HTMLElement;
    const played: KeyframeAnimationOptions[] = [];
    part.animate = ((_: unknown, options: KeyframeAnimationOptions) => {
      played.push(options);
      return { cancel: () => undefined } as Animation;
    }) as typeof part.animate;

    planEntrance(scene, { kinds: {} }, env).play().stop();

    expect(played[0]).toMatchObject({ duration: 900 });
  });
});
