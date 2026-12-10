import {
  DESIGN_LIMITS,
  RATER_GROUP_TYPES,
  type DefinitionProblem,
  type DesignBlock,
  type DesignPage,
  type DesignQuery,
  type RaterGroupType,
  type RepeatOver,
  type ReportDesign,
  type SurveyDefinition,
} from '@orbit360/contract';
import type { ReleasedReport } from '../calc/released-types';

/**
 * The bound on what a design draws. The stored design is bounded by its
 * size; this bounds what it resolves to, which a repeat multiplies: the
 * most blocks and the most figures (a row by a column) a design can draw
 * for a questionnaire. It is worked out from the questionnaire's shape
 * only: how many sections, questions and rater groups there are. No result
 * is read, so the bound says nothing of what is withheld.
 */

/** What of a questionnaire the size of a resolved design depends on. */
export interface DesignShape {
  /** The sections that have a question, each with how many it has. */
  readonly sections: readonly {
    readonly key: string;
    readonly questions: number;
  }[];
  /** Every question that is not for comments. */
  readonly questions: number;
  readonly commentQuestions: number;
  readonly groups: number;
  /** The values of the widest rating scale. */
  readonly scaleValues: number;
}

export interface DesignWeight {
  readonly blocks: number;
  readonly cells: number;
}

const valuesOf = (scale: {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}): number => Math.floor((scale.max - scale.min) / scale.step) + 1;

/** The shape of a questionnaire version under a design, before any cycle of it has a result. */
export function shapeOfSurvey(
  design: Pick<ReportDesign, 'data'>,
  survey: SurveyDefinition,
  groupsInUse: readonly RaterGroupType[] | null,
): DesignShape {
  const questions = survey.sections.flatMap((section) => section.questions);
  const figures = questions.filter(({ type }) => type !== 'TEXT');
  const own = design.data.scoring.competencies;
  const keys =
    own === null
      ? [...new Set(figures.map(({ category }) => category))]
      : own.map(({ key }) => key);
  return {
    sections: keys.map((key) => ({
      key,
      // A design's own competencies may each take any question: the most there can be.
      questions:
        own === null
          ? figures.filter(({ category }) => category === key).length
          : figures.length,
    })),
    questions: figures.length,
    commentQuestions: questions.length - figures.length,
    groups: (groupsInUse ?? RATER_GROUP_TYPES).length,
    scaleValues: Math.max(
      0,
      ...questions.flatMap((question) =>
        'scale' in question && question.scale ? [valuesOf(question.scale)] : [],
      ),
    ),
  };
}

/** The shape of the questionnaire a delivered report is of. Read from which rows there are, never from a result. */
export function shapeOfReleased(released: ReleasedReport): DesignShape {
  return {
    sections: released.sections
      .map(({ key }) => ({
        key,
        questions: released.questions.filter(
          (question) => question.section === key,
        ).length,
      }))
      .filter(({ questions }) => questions > 0),
    questions: released.questions.length,
    commentQuestions: released.comments.length,
    groups: released.groups.length,
    scaleValues: Math.max(
      released.spread.length,
      ...[...released.sectionSpreads.values()].map(({ length }) => length),
    ),
  };
}

/** How many times a repeat draws its page or block: once for each subject, and never less than once. */
const turnsOf = (over: RepeatOver, shape: DesignShape): number =>
  Math.max(
    1,
    over === 'SECTION'
      ? shape.sections.length
      : over === 'RATER_GROUP'
        ? shape.groups
        : shape.commentQuestions,
  );

/** The most rows a query can give at one subject; `section` is the section a repeat is at, where it is at one. */
function rowsOfQuery(
  { rows, pick, limit }: DesignQuery,
  shape: DesignShape,
  section: number | null,
): number {
  const all = ((): number => {
    switch (rows.source) {
      case 'OVERALL':
      case 'SUBJECT':
        return 1;
      case 'SECTIONS':
        return rows.keys?.length ?? shape.sections.length;
      case 'QUESTIONS':
        if (rows.of === 'ALL') return shape.questions;
        if (rows.of === 'SUBJECT') {
          return section === null
            ? 0
            : (shape.sections[section]?.questions ?? 0);
        }
        return Math.max(0, ...shape.sections.map(({ questions }) => questions));
      case 'RATER_GROUPS':
        return rows.groups?.length ?? shape.groups;
      case 'ITEMS':
        return rows.items.length;
      case 'SCALE_VALUES':
        return shape.scaleValues;
    }
  })();
  const picked = pick.kind === 'ALL' ? all : Math.min(all, pick.n);
  return limit === null ? picked : Math.min(picked, limit);
}

const columnsOfQuery = ({ series }: DesignQuery, shape: DesignShape): number =>
  series.kind === 'SELF_AND_OTHERS'
    ? 2
    : series.kind === 'RATER_GROUPS'
      ? (series.groups?.length ?? shape.groups)
      : 1;

interface BlockSize {
  readonly rows: number;
  readonly cells: number;
  /** The rows to a page, where the block runs on to continuation pages. */
  readonly perPage: number | null;
}

function sizeOfBlock(
  block: DesignBlock,
  shape: DesignShape,
  section: number | null,
): BlockSize {
  switch (block.kind) {
    case 'TABLE':
    case 'FIGURE': {
      const rows = rowsOfQuery(block.query, shape, section);
      const columns =
        columnsOfQuery(block.query, shape) +
        (block.kind === 'TABLE' ? block.extraColumns.length : 0);
      return { rows, cells: rows * columns, perPage: block.perPage };
    }
    case 'BIG_NUMBER':
      return { rows: 1, cells: 1, perPage: null };
    case 'COMMENTS': {
      const questions =
        block.questions === 'ALL'
          ? shape.commentQuestions
          : block.questions === 'SUBJECT'
            ? 1
            : block.questions.length;
      const rows = questions * (block.groups?.length ?? shape.groups);
      return { rows, cells: rows, perPage: block.perPage };
    }
    case 'WHO_RESPONDED':
      return { rows: shape.groups, cells: shape.groups, perPage: null };
    default:
      return { rows: 0, cells: 0, perPage: null };
  }
}

const add = (a: DesignWeight, b: DesignWeight): DesignWeight => ({
  blocks: a.blocks + b.blocks,
  cells: a.cells + b.cells,
});

const NOTHING: DesignWeight = { blocks: 0, cells: 0 };

/** One drawing of a page: at a section where the page repeats over sections, otherwise at none. */
function weightOfPageOnce(
  page: DesignPage,
  shape: DesignShape,
  section: number | null,
): DesignWeight {
  const sizes = page.blocks.map((block) => {
    const turns =
      block.repeat === null || page.repeat !== null
        ? 1
        : turnsOf(block.repeat, shape);
    // A block that repeats over sections is at each section in turn.
    const own =
      block.repeat === 'SECTION' && page.repeat === null
        ? shape.sections.map((_, at) => sizeOfBlock(block, shape, at))
        : Array.from({ length: turns }, () =>
            sizeOfBlock(block, shape, section),
          );
    return {
      blocks: Math.max(1, own.length),
      cells: own.reduce((sum, { cells }) => sum + cells, 0),
      paged: own.find(({ perPage }) => perPage !== null) ?? null,
    };
  });
  const paged = sizes.find((size) => size.paged !== null)?.paged ?? null;
  // Every other block is drawn again on each continuation page.
  const parts =
    paged === null || paged.perPage === null
      ? 1
      : Math.max(1, Math.ceil(paged.rows / paged.perPage));
  return sizes.reduce<DesignWeight>(
    (sum, size) =>
      add(sum, {
        blocks: size.blocks * parts,
        cells: size.paged !== null ? size.cells : size.cells * parts,
      }),
    NOTHING,
  );
}

/** The most a design draws for a questionnaire of this shape: its blocks, and its figures and comment cells. */
export function designWeight(
  design: Pick<ReportDesign, 'pages'>,
  shape: DesignShape,
): DesignWeight {
  return design.pages.reduce<DesignWeight>((sum, page) => {
    if (page.repeat === null) {
      return add(sum, weightOfPageOnce(page, shape, null));
    }
    if (page.repeat.over === 'SECTION' && shape.sections.length > 0) {
      return shape.sections.reduce(
        (inner, _, at) => add(inner, weightOfPageOnce(page, shape, at)),
        sum,
      );
    }
    const once = weightOfPageOnce(page, shape, null);
    const turns = turnsOf(page.repeat.over, shape);
    return add(sum, {
      blocks: once.blocks * turns,
      cells: once.cells * turns,
    });
  }, NOTHING);
}

const counted = (value: number): string => value.toLocaleString('en-GB');

/** Whether a design draws more than a report may hold, for a questionnaire of this shape. */
export function isOverWeight(
  design: Pick<ReportDesign, 'pages'>,
  shape: DesignShape,
): boolean {
  const { blocks, cells } = designWeight(design, shape);
  return (
    blocks > DESIGN_LIMITS.resolvedBlocks || cells > DESIGN_LIMITS.resolvedCells
  );
}

/** The reasons a design draws more than a report may hold; empty where it does not. */
export function weightProblems(
  design: Pick<ReportDesign, 'pages'>,
  shape: DesignShape,
): readonly DefinitionProblem[] {
  const { blocks, cells } = designWeight(design, shape);
  return [
    ...(cells > DESIGN_LIMITS.resolvedCells
      ? [
          {
            path: 'pages',
            message: `For this questionnaire the design draws ${counted(cells)} figures, and a report may hold at most ${counted(DESIGN_LIMITS.resolvedCells)}. Repeat fewer tables, or give their rows a limit.`,
          },
        ]
      : []),
    ...(blocks > DESIGN_LIMITS.resolvedBlocks
      ? [
          {
            path: 'pages',
            message: `For this questionnaire the design draws ${counted(blocks)} blocks, and a report may hold at most ${counted(DESIGN_LIMITS.resolvedBlocks)}. Repeat fewer blocks.`,
          },
        ]
      : []),
  ];
}
