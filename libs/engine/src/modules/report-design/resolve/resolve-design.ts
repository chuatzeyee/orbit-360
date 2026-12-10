import type {
  DesignBlock,
  DesignBlockView,
  DesignPage,
  ReportDesign,
  ResolvedDesign,
  ResolvedPage,
} from '@orbit360/contract';
import { releasedOf } from '../calc/released';
import { isOverWeight, shapeOfReleased } from '../check/design-weight';
import type { ReleasedReport, ReportForDesign } from '../calc/released-types';
import type { Subject } from '../calc/rows';
import { DATA_KINDS, blockViewOf } from './blocks';
import { chaptersOf } from './chapters';
import { baseOf, type BlockContext } from './context';
import { mergeTextOf } from './merge-fields';
import { pagedViews } from './paging';
import { pageInstancesOf, subjectsOf, type PageInstance } from './repeat';
import { rowsOf } from './rows-of';
import { resolvedFieldOf, resolvedThemeOf } from './theme-colours';
import { RESOLVE_WORDS } from './words';

/**
 * THE ONE CALCULATION LAYER. A design and a delivered report in, the pages
 * a renderer draws out: repeats run out, conditions applied, keys made,
 * every figure as text rounded once or as a marker. Pure: the same design
 * and report give the same result, and the report is read through the one
 * reader (calc/released.ts), which gives released values and markers only.
 *
 * It takes the report, never stored results or answers: nothing behind a
 * marker is in reach, whatever a design asks for.
 */

/** A block of a page with the subject it is drawn at: the page's, or its own where the block repeats. */
interface Drawn {
  readonly block: DesignBlock;
  readonly id: string;
  readonly subject: Subject | null;
}

function drawnOf(
  page: DesignPage,
  instance: PageInstance,
  released: ReleasedReport,
): readonly Drawn[] {
  return page.blocks.flatMap((block): Drawn[] => {
    if (block.repeat === null || instance.subject !== null) {
      return [{ block, id: block.id, subject: instance.subject }];
    }
    return subjectsOf(block.repeat, released).map((subject, at) => ({
      block,
      id: `${block.id}-${at + 1}`,
      subject,
    }));
  });
}

/** Where the report has nothing it may show: the blocks of results give way to one statement, the report's own. */
function withStatement(
  drawn: readonly Drawn[],
): readonly (Drawn | 'STATEMENT')[] {
  const first = drawn.findIndex(({ block }) => DATA_KINDS.includes(block.kind));
  return drawn.flatMap((each, at): (Drawn | 'STATEMENT')[] => {
    if (!DATA_KINDS.includes(each.block.kind)) return [each];
    return at === first ? ['STATEMENT'] : [];
  });
}

interface Made {
  readonly instance: PageInstance;
  readonly key: string;
  readonly blocks: readonly DesignBlockView[];
}

function pagesOfInstance(
  instance: PageInstance,
  design: ReportDesign,
  released: ReleasedReport,
  sectionPages: ReadonlyMap<string, string>,
): readonly Made[] {
  const { page } = instance;
  const all = drawnOf(page, instance, released);
  const drawn = released.nothingShown ? withStatement(all) : all;
  const firstData = all.find(({ block }) => DATA_KINDS.includes(block.kind));
  const placed = drawn.map((each) => (each === 'STATEMENT' ? firstData : each));
  const rows = rowsOf(
    placed.map((each) => each?.block ?? { col: 1, span: 12 }),
  );
  const views: DesignBlockView[] = [];
  const sources: DesignBlock[] = [];
  drawn.forEach((each, at) => {
    const source = placed[at];
    if (source === undefined) return;
    const base = baseOf(source.block, source.id, rows[at], source.subject);
    const context: BlockContext = {
      released,
      design,
      subject: source.subject,
      noSubjectOf: instance.noSubjectOf,
      sectionPages,
    };
    const view: DesignBlockView | null =
      each === 'STATEMENT'
        ? { ...base, kind: 'STATEMENT', text: released.facts.nothingToShow }
        : blockViewOf(source.block, base, context);
    if (view !== null) {
      views.push(view);
      sources.push(source.block);
    }
  });
  return pagedViews(views, sources).map((blocks, part) => ({
    instance,
    key: part === 0 ? instance.key : `${instance.key}-${part + 1}`,
    blocks,
  }));
}

/** The page number and the ring of pages, which need every page to be known. */
function finished(
  view: DesignBlockView,
  source: DesignBlock | undefined,
  index: number,
  ticks: readonly { readonly index: number; readonly chapter: number }[],
  chapters: number,
): DesignBlockView {
  if (view.kind === 'PAGE_NUMBER') {
    return {
      ...view,
      text:
        source?.kind === 'PAGE_NUMBER' && source.format === 'N_OF_M'
          ? RESOLVE_WORDS.pageOf(index + 1, ticks.length)
          : String(index + 1),
    };
  }
  if (view.kind === 'MARK') {
    return {
      ...view,
      ticks,
      label: RESOLVE_WORDS.ring(ticks.length, chapters),
    };
  }
  return view;
}

/**
 * What a design past the bound resolves to: its first page with one
 * statement. The checks refuse such a design; this is for one that was
 * stored past them, so that no reader is sent a report of any size.
 */
function tooLarge(design: ReportDesign): ResolvedDesign {
  const [page] = design.pages;
  return {
    theme: resolvedThemeOf(design.theme, design.motion),
    chapters: [{ name: '', start: 0, end: 1 }],
    pages: [
      {
        key: page.id,
        pageId: page.id,
        index: 0,
        chapter: 0,
        name: 'Report',
        field: resolvedFieldOf(page.field),
        align: 'TOP',
        transition: page.transition,
        dwellMs: page.dwellMs ?? design.motion.dwellMs,
        auto: false,
        subject: null,
        blocks: [
          {
            id: 'too-large',
            col: 1,
            span: 12,
            row: 1,
            motion: {
              entrance: 'NONE',
              order: 0,
              delayMs: 0,
              durationMs: null,
            },
            carry: null,
            kind: 'STATEMENT',
            text: RESOLVE_WORDS.tooLarge,
          },
        ],
      },
    ],
  };
}

/** A design resolved against one delivered report. */
export function resolveDesign(
  design: ReportDesign,
  report: ReportForDesign,
): ResolvedDesign {
  const released = releasedOf(report, design.data);
  if (isOverWeight(design, shapeOfReleased(released))) return tooLarge(design);
  const instances = pageInstancesOf(design.pages, released);
  // The first page about each section is where a row of sections opens.
  const sectionPages = new Map<string, string>();
  instances.forEach(({ subject, key }) => {
    if (subject?.over === 'SECTION' && !sectionPages.has(subject.key)) {
      sectionPages.set(subject.key, key);
    }
  });
  const made = instances.flatMap((instance) =>
    pagesOfInstance(instance, design, released, sectionPages),
  );
  const { chapters, of } = chaptersOf(
    made.map(({ instance }) => instance.page.chapter),
  );
  const ticks = made.map((_, index) => ({ index, chapter: of[index] }));
  const pages = made.map(({ instance, key, blocks }, index): ResolvedPage => {
    const { page, subject, turn } = instance;
    const turned =
      page.repeat?.alternate && turn % 2 === 1 ? page.repeat.alternate : null;
    const byId = new Map(page.blocks.map((block) => [block.id, block]));
    return {
      key,
      pageId: page.id,
      index,
      chapter: of[index],
      name: mergeTextOf(page.name, {
        released,
        subject,
        noSubjectOf: instance.noSubjectOf,
      }),
      field: resolvedFieldOf(turned?.field ?? page.field),
      align: page.align,
      transition: turned?.transition ?? page.transition,
      dwellMs: page.dwellMs ?? design.motion.dwellMs,
      auto: page.auto,
      subject: subject?.key ?? null,
      blocks: blocks.map((view) =>
        finished(
          view,
          byId.get(view.id) ?? byId.get(view.id.replace(/-\d+$/, '')),
          index,
          ticks,
          chapters.length,
        ),
      ),
    };
  });
  return {
    theme: resolvedThemeOf(design.theme, design.motion),
    chapters,
    pages,
  };
}
