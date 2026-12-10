import { STARTING_DESIGNS } from '@orbit360/contract';
import {
  reportDesignCheckCheckDesign as check,
  reportDesignCheckDesignCompleteness as completeness,
  reportDesignDefaultsStartingDesigns as starting,
  reportDesignResolveCommentsShown as shown,
} from '@orbit360/engine';
import { withEveryComment } from './every-comment';

describe('withEveryComment', () => {
  it.each(STARTING_DESIGNS)(
    'makes the starting design %s one the platform can publish as it is',
    (name) => {
      const design = withEveryComment(starting.startingDesignOf(name));

      expect(shown.showsEveryComment(design)).toBe(true);
      expect(check.checkDesign(design)).toMatchObject({ ok: true });
      expect(
        completeness.designPublicationProblems(design, 'GENERAL', null),
      ).toEqual([]);
    },
  );

  it('gives the blank design a comments page before its last page, which stays the account of anonymity', () => {
    const blank = starting.startingDesignOf('BLANK');
    const design = withEveryComment(blank);

    expect(shown.showsEveryComment(blank)).toBe(false);
    expect(design.pages.map(({ name }) => name)).toEqual([
      'First page',
      'Comments',
      'How anonymity works',
    ]);
    expect(design.pages[1].blocks.map(({ kind }) => kind)).toEqual([
      'HEADING',
      'COMMENTS',
    ]);
  });

  it('leaves alone a design that already shows every comment, and never repeats an identifier', () => {
    const once = withEveryComment(starting.startingDesignOf('BLANK'));
    expect(withEveryComment(once)).toBe(once);

    const narrowed = {
      ...once,
      pages: once.pages.map((page) => ({
        ...page,
        blocks: page.blocks.map((block) =>
          block.kind === 'COMMENTS' ? { ...block, groups: [] } : block,
        ),
      })),
    };
    const again = withEveryComment(narrowed);
    const ids = [
      ...again.pages.map(({ id }) => id),
      ...again.pages.flatMap(({ blocks }) => blocks.map(({ id }) => id)),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    expect(shown.showsEveryComment(again)).toBe(true);
  });
});
