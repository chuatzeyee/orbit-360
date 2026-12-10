import type { DesignBlock, ReportDesign } from '@orbit360/contract';
import {
  reportDesignCheckWalk as walk,
  reportDesignDefaultsMake as make,
  reportDesignResolveCommentsShown as shown,
} from '@orbit360/engine';

/**
 * The platform publishes only a design that shows every comment: results are
 * read without any filter a design could ask for. A starting design that has
 * no comments block for every question and every group is given a page with
 * one, before its last page, so that what a person starts from can be
 * published as it is. A design that already shows every comment is returned
 * unchanged.
 */
export function withEveryComment(design: ReportDesign): ReportDesign {
  if (shown.showsEveryComment(design)) {
    return design;
  }
  const taken = new Set([
    ...design.pages.map(({ id }) => id),
    ...walk.blocksOf(design).map(({ block }) => block.id),
  ]);
  const free = (wanted: string): string => {
    let id = wanted;
    for (let n = 2; taken.has(id); n += 1) {
      id = `${wanted}-${n}`;
    }
    taken.add(id);
    return id;
  };
  const blocks: readonly DesignBlock[] = [
    {
      ...make.at(free('comments-title'), 1, 12, 'WORDS', 1),
      kind: 'HEADING',
      text: 'Comments',
      level: 'TITLE',
      size: 'L',
    },
    {
      ...make.at(free('comments-all'), 1, 12, 'RISE', 2),
      kind: 'COMMENTS',
      questions: 'ALL',
      groups: null,
      perPage: null,
    },
  ];
  const page = make.pageOf(free('comments'), 'Comments', 'PAPER', blocks);
  const before = Math.max(design.pages.length - 1, 0);
  return {
    ...design,
    pages: [
      ...design.pages.slice(0, before),
      page,
      ...design.pages.slice(before),
    ],
  };
}
