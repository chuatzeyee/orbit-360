import type { DesignBlockView } from '@orbit360/contract';
import { type Stack, footOf, layoutOf } from './page-layout';

const at = (id: string, col: number, span: number, kind = 'RICH_TEXT') =>
  ({ id, col, span, kind }) as unknown as DesignBlockView;

/** A layout written short: a block is its id, a split is its stacks in brackets. */
function shape(stack: Stack): unknown {
  return stack.nodes.map((node) =>
    node.kind === 'block'
      ? node.view.id
      : node.stacks.map((inner) => ({
          [`${inner.col}+${inner.span}`]: shape(inner),
        })),
  );
}

describe('the layout of a page', () => {
  it('stands blocks that fill the width one under another', () => {
    expect(shape(layoutOf([at('a', 1, 12), at('b', 1, 12)]))).toEqual([
      'a',
      'b',
    ]);
  });

  it('splits a run of blocks that share no column into stacks side by side', () => {
    const page = layoutOf([
      at('title', 1, 6),
      at('label', 7, 6),
      at('figure', 1, 6),
      at('table', 7, 6),
      at('pair', 1, 5),
    ]);
    expect(shape(page)).toEqual([
      [{ '1+6': ['title', 'figure', 'pair'] }, { '7+6': ['label', 'table'] }],
    ]);
  });

  it('ends a split at a block that crosses its stacks', () => {
    const page = layoutOf([
      at('title', 1, 8),
      at('figure', 9, 4),
      at('key', 9, 4),
      at('table', 1, 12),
    ]);
    expect(shape(page)).toEqual([
      [{ '1+8': ['title'] }, { '9+4': ['figure', 'key'] }],
      'table',
    ]);
  });

  it('keeps a block beside what follows it in other columns, whatever stands between', () => {
    const page = layoutOf([
      at('title', 1, 5),
      at('prompt', 1, 5),
      at('said', 6, 7),
    ]);
    expect(shape(page)).toEqual([
      [{ '1+5': ['title', 'prompt'] }, { '6+7': ['said'] }],
    ]);
  });

  it('splits again inside a stack', () => {
    const page = layoutOf([
      at('head', 1, 8),
      at('x', 1, 4),
      at('y', 5, 4),
      at('z', 9, 4),
    ]);
    expect(shape(page)).toEqual([
      [
        { '1+8': ['head', [{ '1+4': ['x'] }, { '5+4': ['y'] }]] },
        { '9+4': ['z'] },
      ],
    ]);
  });

  it('gives three parts under one title', () => {
    const page = layoutOf([
      at('title', 1, 12),
      at('a', 1, 5),
      at('b', 6, 4),
      at('c', 10, 3),
      at('a2', 1, 5),
      at('b2', 6, 4),
      at('c2', 10, 3),
    ]);
    expect(shape(page)).toEqual([
      'title',
      [{ '1+5': ['a', 'a2'] }, { '6+4': ['b', 'b2'] }, { '10+3': ['c', 'c2'] }],
    ]);
  });

  it('centres a stack that holds only a mark, and stands a title alone at the foot', () => {
    const cover = layoutOf([
      at('name', 1, 7, 'HEADING'),
      at('rings', 8, 5, 'WHO_RESPONDED'),
      at('facts', 1, 7, 'FACTS'),
    ]);
    const split = cover.nodes[0];
    expect(split.kind === 'split' && split.stacks.map((s) => s.align)).toEqual([
      'rail',
      'centre',
    ]);
    const section = layoutOf([
      at('title', 1, 8, 'HEADING'),
      at('figure', 9, 4, 'BIG_NUMBER'),
      at('table', 1, 12, 'TABLE'),
    ]);
    const head = section.nodes[0];
    expect(head.kind === 'split' && head.stacks.map((s) => s.align)).toEqual([
      'end',
      'start',
    ]);
  });

  it('holds every block once, whatever the places', () => {
    const blocks = [
      at('a', 1, 3),
      at('b', 4, 3),
      at('c', 3, 2),
      at('d', 7, 6),
      at('e', 1, 12),
      at('f', 2, 4),
    ];
    const seen: string[] = [];
    const walk = (stack: Stack): void =>
      stack.nodes.forEach((node) =>
        node.kind === 'block'
          ? seen.push(node.view.id)
          : node.stacks.forEach(walk),
      );
    walk(layoutOf(blocks));
    expect([...seen].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('stands a stack where its first block that says so stands, whatever its kinds', () => {
    const middle = { ...at('figure', 7, 6, 'FIGURE'), stand: 'MIDDLE' };
    const bottom = { ...at('table', 7, 6, 'TABLE'), stand: 'BOTTOM' };
    const page = (right: DesignBlockView) =>
      layoutOf([at('text', 1, 6), at('more', 1, 6), right]);
    const alignOf = (stack: Stack) =>
      stack.nodes.flatMap((node) =>
        node.kind === 'split' ? node.stacks.map(({ align }) => align) : [],
      );
    expect(alignOf(page(middle as DesignBlockView))).toEqual([
      'rail',
      'centre',
    ]);
    expect(alignOf(page(bottom as DesignBlockView))).toEqual(['rail', 'end']);
    expect(
      alignOf(
        page({ ...at('h', 7, 6, 'HEADING'), stand: 'TOP' } as DesignBlockView),
      ),
    ).toEqual(['rail', 'start']);
  });

  it('pins to the foot from the first block that asks for it, and a closing run of page number and copyright line', () => {
    const asked = layoutOf([
      at('a', 1, 12),
      { ...at('b', 1, 6), stand: 'FOOT' } as DesignBlockView,
      at('c', 7, 6),
    ]);
    expect(footOf(asked)).toBe(1);
    const closing = layoutOf([
      at('a', 1, 12),
      at('n', 1, 6, 'PAGE_NUMBER'),
      at('c', 7, 6, 'COPYRIGHT'),
    ]);
    expect(footOf(closing)).toBe(1);
    const two = layoutOf([
      at('a', 1, 12),
      at('c', 1, 12, 'COPYRIGHT'),
      at('n', 1, 12, 'PAGE_NUMBER'),
    ]);
    expect(footOf(two)).toBe(1);
    expect(footOf(layoutOf([at('a', 1, 12), at('b', 1, 12)]))).toBeNull();
    expect(
      footOf(layoutOf([at('n', 1, 12, 'PAGE_NUMBER'), at('b', 1, 12)])),
    ).toBeNull();
  });
});
