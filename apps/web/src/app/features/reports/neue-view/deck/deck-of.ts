// The deck of a report: its pages in order and the chapters they fall under, worked
// out from the report itself and from what its template chose to show: a block the
// template leaves out has no page. Pure: the same report gives the same deck, key for key,
// and the deck holds names only, never a figure, a count or a comment.
import type { RateeReportDetail } from '@orbit360/contract';
import { blockOf } from '../../report-view/layout-find';
import { commentQuestionsIn, sectionsIn } from '../scene/chosen';
import type {
  NeueChapter,
  NeueDeck,
  NeueDeckEntry,
  NeueEntrance,
  NeueField,
} from './deck.types';
import { DECK_WORDS } from './deck.words';

type Row = Omit<NeueDeckEntry, 'index' | 'chapter' | 'short'>;

/** The longest name a control carries whole. */
const SHORT_MOST = 28;

/** A name for Back and forward: whole where it fits, otherwise cut on a word and ended with an ellipsis. */
export function shortOf(name: string): string {
  if (name.length <= SHORT_MOST) {
    return name;
  }
  const head = name.slice(0, SHORT_MOST - 1);
  const space = head.lastIndexOf(' ');
  return `${(space > 0 ? head.slice(0, space) : head).replace(/[\s,;:]+$/, '')}…`;
}

const turn = <T>(pair: readonly [T, T], at: number): T => pair[at % 2];

const SECTION_FIELDS: readonly [NeueField, NeueField] = ['white', 'paper'];
const SECTION_ENTRANCES: readonly [NeueEntrance, NeueEntrance] = [
  'wipe',
  'rise',
];
const VOICE_FIELDS: readonly [NeueField, NeueField] = ['paper', 'white'];
const VOICE_ENTRANCES: readonly [NeueEntrance, NeueEntrance] = ['rise', 'wipe'];

/** A page a section the template's block of questions lists: none where the template leaves the block out. */
function sectionRows(report: RateeReportDetail): readonly Row[] {
  return sectionsIn(report).map((section, at) => ({
    key: `section-${at + 1}`,
    name: section.name,
    field: turn(SECTION_FIELDS, at),
    enter: turn(SECTION_ENTRANCES, at),
    placement: 'data',
    auto: true,
    module: 'section',
    subject: section.subject,
  }));
}

/** A page a comment question the template's block of comments lists and that has a cell; one page that says so where none of them holds a released comment the block shows. */
function voiceRows(report: RateeReportDetail): readonly Row[] {
  const shown = new Set<string>(
    blockOf(report.layout, 'COMMENTS')?.groups ?? [],
  );
  const asked = commentQuestionsIn(report).filter(
    (question) => question.cells.length > 0,
  );
  if (asked.length === 0) {
    return [];
  }
  const page = (
    at: number,
  ): Pick<Row, 'field' | 'enter' | 'placement' | 'auto' | 'module'> => ({
    field: turn(VOICE_FIELDS, at),
    enter: turn(VOICE_ENTRANCES, at),
    placement: 'data',
    auto: true,
    module: 'comments',
  });
  const released = asked.some((question) =>
    question.cells.some(
      (cell) => cell.outcome === 'RELEASED' && shown.has(cell.raterGroupType),
    ),
  );
  if (!released) {
    return [
      {
        key: 'comments-none',
        name: DECK_WORDS.pages.noComments,
        subject: null,
        ...page(0),
      },
    ];
  }
  return asked.map((question, at) => ({
    key: `comments-${at + 1}`,
    name: question.title,
    subject: question.id,
    ...page(at),
  }));
}

/** The blocks that hold the overall figure or the figures of the sections: the overall picture is drawn where the template has one of them. */
const PICTURE_BLOCKS = [
  'SUMMARY',
  'OVERALL',
  'BY_RATER_GROUP',
  'BY_COMPETENCY',
] as const;

export function deckOf(report: RateeReportDetail): NeueDeck {
  const { chapters, pages } = DECK_WORDS;
  const something = report.layout.nothingToShow === null;
  const rated = something && report.combined !== null;
  const picture =
    rated && PICTURE_BLOCKS.some((kind) => blockOf(report.layout, kind));
  /** The lists the server made: the template's strengths and areas, or its highlights. */
  const standouts =
    rated &&
    (blockOf(report.layout, 'STRENGTHS_AND_AREAS') !== undefined ||
      blockOf(report.layout, 'HIGHLIGHTS') !== undefined);
  const parts: readonly (readonly [string, readonly Row[]])[] = [
    [
      chapters.start,
      [
        {
          key: 'cover',
          name: pages.cover,
          field: 'paper',
          enter: 'rise',
          placement: 'story',
          auto: true,
          module: 'cover',
          subject: null,
        },
        {
          key: 'how-to-read',
          name: pages.howToRead,
          field: 'royal',
          enter: 'wipe',
          placement: 'story',
          auto: true,
          module: 'how-to-read',
          subject: null,
        },
      ],
    ],
    [
      chapters.picture,
      picture
        ? [
            {
              key: 'overall',
              name: pages.overall,
              field: 'ink',
              enter: 'rise',
              placement: 'story',
              auto: true,
              module: 'overall',
              subject: null,
            },
          ]
        : [],
    ],
    [chapters.sections, something ? sectionRows(report) : []],
    [
      chapters.standouts,
      standouts
        ? [
            {
              key: 'standouts',
              name: pages.standouts,
              field: 'lavender',
              enter: 'split',
              placement: 'data',
              auto: true,
              module: 'standouts',
              subject: null,
            },
          ]
        : [],
    ],
    [chapters.comments, something ? voiceRows(report) : []],
    [
      '',
      [
        {
          key: 'closing',
          name: pages.closing,
          field: 'ink',
          enter: 'split',
          placement: 'story',
          auto: false,
          module: 'closing',
          subject: null,
        },
      ],
    ],
  ];
  const kept = parts.filter(([, rows]) => rows.length > 0);
  const starts = kept.map((_, at) =>
    kept.slice(0, at).reduce((sum, [, rows]) => sum + rows.length, 0),
  );
  const made: readonly NeueChapter[] = kept.map(([name, rows], at) => ({
    name,
    start: starts[at],
    end: starts[at] + rows.length,
  }));
  const entries = kept.flatMap(([, rows], chapter) =>
    rows.map(
      (row, at): NeueDeckEntry => ({
        ...row,
        short: shortOf(row.name),
        index: starts[chapter] + at,
        chapter,
      }),
    ),
  );
  return { entries, chapters: made };
}
