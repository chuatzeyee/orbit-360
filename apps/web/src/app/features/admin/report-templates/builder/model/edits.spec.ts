import {
  DESIGN_BLOCK_KINDS,
  DESIGN_LIMITS,
  type ReportDesign,
  type StoredDesignBlockKind,
} from '@orbit360/contract';
import {
  reportDesignCheckCheckDesign as check,
  reportDesignDefaultsBlankDesign as blank,
  reportDesignDefaultsReelDesign as reel,
} from '@orbit360/engine';
import {
  addBlock,
  blockOf,
  changeBlock,
  duplicateBlock,
  hasRoom,
  moveBlock,
  moveBlockTo,
  placeBlock,
  removeBlock,
} from './block-edits';
import { freshIds, idsOf } from './ids';
import {
  addPage,
  changePage,
  duplicatePage,
  movePage,
  removePage,
  splitPage,
} from './page-edits';

const BLANK: ReportDesign = blank.BLANK_REPORT_DESIGN;
const STORED = DESIGN_BLOCK_KINDS.filter(
  (kind): kind is StoredDesignBlockKind => kind !== 'STATEMENT',
);
const idsIn = (design: ReportDesign, page: number) =>
  design.pages[page].blocks.map((block) => block.id);
const problemsOf = (design: ReportDesign) => {
  const checked = check.checkDesign(design);
  return checked.ok ? [] : checked.problems;
};

describe('ids', () => {
  it('makes ids nobody has, with no hyphen in them', () => {
    const ids = freshIds(reel.REEL_REPORT_DESIGN, 'block', 3);
    const taken = idsOf(reel.REEL_REPORT_DESIGN);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) {
      expect(taken.has(id)).toBe(false);
      expect(id).toMatch(/^block\d+$/);
    }
  });
});

describe('block edits', () => {
  it.each(STORED)('adds a %s that passes the checks as it is', (kind) => {
    const { design, id } = addBlock(BLANK, 0, kind, null);
    expect(id).not.toBeNull();
    expect(problemsOf(design)).toEqual([]);
    expect(blockOf(design, 0, id)?.kind).toBe(kind);
  });

  it('adds a block after the one named, or at the end', () => {
    const first = addBlock(BLANK, 0, 'SEPARATOR', 'first-title');
    const second = addBlock(first.design, 0, 'SPACER', 'first-title');
    const last = addBlock(second.design, 0, 'COPYRIGHT', null);
    expect(idsIn(last.design, 0)).toEqual([
      'first-title',
      second.id,
      first.id,
      last.id,
    ]);
  });

  it('gives each new block the next step of the entrance', () => {
    const { design, id } = addBlock(BLANK, 0, 'RICH_TEXT', null);
    expect(blockOf(design, 0, id)?.motion.order).toBe(2);
  });

  it('adds nothing to a full page', () => {
    let design = BLANK;
    while (hasRoom(design, 0)) design = addBlock(design, 0, 'SPACER', null).design;
    expect(design.pages[0].blocks).toHaveLength(DESIGN_LIMITS.blocksPerPage);
    const more = addBlock(design, 0, 'SPACER', null);
    expect(more.design).toBe(design);
    expect(more.id).toBeNull();
    expect(duplicateBlock(design, 0, 'first-title').design).toBe(design);
  });

  it('duplicates a block after itself with an id of its own and no carry', () => {
    const carried = changeBlock(BLANK, 0, 'first-title', (block) => ({
      ...block,
      carry: { key: 'name', bySubject: false },
    }));
    const { design, id } = duplicateBlock(carried, 0, 'first-title');
    expect(idsIn(design, 0)).toEqual(['first-title', id]);
    expect(blockOf(design, 0, id)?.carry).toBeNull();
    expect(problemsOf(design)).toEqual([]);
  });

  it('removes a block, and nothing where it is not there', () => {
    expect(idsIn(removeBlock(BLANK, 1, 'anonymity-title'), 1)).toEqual([
      'anonymity-account',
    ]);
    expect(removeBlock(BLANK, 1, 'nobody')).toBe(BLANK);
    expect(removeBlock(BLANK, 9, 'anonymity-title')).toBe(BLANK);
  });

  it('moves a block earlier and later, and stops at either end', () => {
    const later = moveBlock(BLANK, 1, 'anonymity-title', 1);
    expect(idsIn(later, 1)).toEqual(['anonymity-account', 'anonymity-title']);
    expect(moveBlock(later, 1, 'anonymity-title', 1)).toBe(later);
    expect(moveBlock(BLANK, 1, 'anonymity-title', -1)).toBe(BLANK);
    expect(idsIn(moveBlockTo(later, 1, 'anonymity-title', 0), 1)).toEqual(
      idsIn(BLANK, 1),
    );
  });

  it('places a block inside the twelve columns', () => {
    const placed = placeBlock(BLANK, 0, 'first-title', { col: 9, span: 9 });
    expect(blockOf(placed, 0, 'first-title')).toMatchObject({ col: 4, span: 9 });
    expect(problemsOf(placed)).toEqual([]);
    expect(placeBlock(BLANK, 0, 'first-title', { col: 1, span: 12 })).toBe(
      BLANK,
    );
  });
});

describe('page edits', () => {
  it('adds an empty page after the one named, with a name of its own', () => {
    const { design, index } = addPage(BLANK, 0);
    expect(index).toBe(1);
    expect(design.pages.map((page) => page.name)).toEqual([
      'First page',
      'Untitled page',
      'How anonymity works',
    ]);
    expect(design.pages[1].blocks).toEqual([]);
    expect(problemsOf(design)).toEqual([]);
    const again = addPage(design, 1);
    expect(again.design.pages[2].name).toBe('Untitled page 2');
    expect(problemsOf(again.design)).toEqual([]);
  });

  it('adds no page beyond the limit', () => {
    let design = BLANK;
    for (let n = 0; n < DESIGN_LIMITS.pages + 2; n += 1) {
      design = addPage(design, 0).design;
    }
    expect(design.pages).toHaveLength(DESIGN_LIMITS.pages);
    expect(addPage(design, 0).index).toBeNull();
  });

  it('duplicates a page with ids of its own', () => {
    const { design, index } = duplicatePage(reel.REEL_REPORT_DESIGN, 0);
    expect(index).toBe(1);
    expect(design.pages[1].name).toBe(`${design.pages[0].name} copy`);
    expect(design.pages[1].blocks).toHaveLength(design.pages[0].blocks.length);
    expect(idsOf(design).size).toBe(
      idsOf(reel.REEL_REPORT_DESIGN).size + 1 + design.pages[0].blocks.length,
    );
    expect(problemsOf(design)).toEqual([]);
  });

  it('removes a page but never the last', () => {
    const one = removePage(BLANK, 0);
    expect(one.pages.map((page) => page.id)).toEqual(['anonymity']);
    expect(removePage(one, 0)).toBe(one);
  });

  it('moves a page and stops at either end', () => {
    const moved = movePage(BLANK, 0, 1);
    expect(moved.pages.map((page) => page.id)).toEqual(['anonymity', 'first']);
    expect(movePage(moved, 1, 5)).toBe(moved);
    expect(movePage(BLANK, 0, -3)).toBe(BLANK);
  });

  it('changes one page', () => {
    const changed = changePage(BLANK, 0, (page) => ({
      ...page,
      field: { kind: 'ROLE', role: 'DEEP' },
    }));
    expect(changed.pages[0].field).toEqual({ kind: 'ROLE', role: 'DEEP' });
    expect(changed.pages[1]).toBe(BLANK.pages[1]);
    expect(changePage(BLANK, 0, (page) => page)).toBe(BLANK);
  });
});

describe('placing a new block', () => {
  it('stands a new block beside the one chosen where that leaves room in its row', () => {
    const first = addBlock(BLANK, 0, 'HEADING', null);
    const narrowed = placeBlock(first.design, 0, first.id ?? '', {
      col: 1,
      span: 6,
    });
    const { design, id } = addBlock(narrowed, 0, 'BIG_NUMBER', first.id);
    expect(blockOf(design, 0, id)).toMatchObject({ col: 7, span: 6 });
    expect(problemsOf(design)).toEqual([]);
  });

  it('takes the whole width after a block that fills it, and with nothing chosen', () => {
    const first = addBlock(BLANK, 0, 'HEADING', null);
    const { design, id } = addBlock(first.design, 0, 'TABLE', first.id);
    expect(blockOf(design, 0, id)).toMatchObject({ col: 1, span: 12 });
    const loose = addBlock(first.design, 0, 'TABLE', null);
    expect(blockOf(loose.design, 0, loose.id)).toMatchObject({
      col: 1,
      span: 12,
    });
  });
});

describe('page names and splitting', () => {
  it('calls a new page Untitled page, with a number only where that name is taken', () => {
    const one = addPage(BLANK, 0);
    expect(one.design.pages[one.index ?? 0].name).toBe('Untitled page');
    const two = addPage(one.design, 0);
    expect(two.design.pages[two.index ?? 0].name).toBe('Untitled page 2');
  });

  it('moves a block and all after it to a new page straight after, on the same field', () => {
    let design = BLANK;
    const ids: string[] = [];
    for (const kind of ['HEADING', 'TABLE', 'FIGURE', 'SEPARATOR'] as const) {
      const added = addBlock(design, 0, kind, ids[ids.length - 1] ?? null);
      design = added.design;
      ids.push(added.id ?? '');
    }
    const before = idsIn(design, 0);
    const from = before.indexOf(ids[2]);
    const split = splitPage(design, 0, ids[2]);
    expect(split.index).toBe(1);
    expect(idsIn(split.design, 0)).toEqual(before.slice(0, from));
    expect(idsIn(split.design, 1)).toEqual(before.slice(from));
    expect(split.design.pages[1].field).toEqual(design.pages[0].field);
    expect(split.design.pages[1].repeat).toEqual(design.pages[0].repeat);
    expect(split.design.pages).toHaveLength(design.pages.length + 1);
    expect(problemsOf(split.design)).toEqual([]);
  });

  it('splits nothing at the first block of a page, or at a block that is not there', () => {
    const first = addBlock(BLANK, 0, 'HEADING', null);
    const head = idsIn(first.design, 0)[0];
    expect(splitPage(first.design, 0, head)).toEqual({
      design: first.design,
      index: null,
    });
    expect(splitPage(first.design, 0, 'nobody').index).toBeNull();
  });
});
