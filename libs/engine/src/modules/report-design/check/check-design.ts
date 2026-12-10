import {
  DESIGN_LIMITS,
  fieldsWrittenIn,
  type DefinitionProblem,
  type DesignMergeField,
  type DesignPage,
  type RepeatOver,
  type ReportDesign,
  type RblOption,
} from '@orbit360/contract';
import { checkDefinition } from '../../report-template/definition/schema';
import { layoutDefinitionOf } from '../migrate/layout-definition';
import { DESIGN_SCHEMA, type ShapedDesign } from '../schema/design-schema';
import { sizeOfRichText } from '../schema/text-schema';
import { problemsOfIssue } from './issue-words';
import { entranceProblems } from './motion-rules';
import { queryProblems } from './query-rules';
import { blocksOf, type PlacedBlock } from './walk';

/**
 * The one check of a design at every entry: save, publication, preview,
 * binding and every read of a stored one. In order, each naming every field
 * it refuses:
 * 1. the size as sent, at most 200 kB;
 * 2. the shape, strict at every depth, with the limits;
 * 3. the data settings, by version 1's own schema and gate of agreed
 *    options, so that nothing is agreed here that version 1 does not agree;
 * 4. what the shape cannot say: ids used once, a carry key once a page, the
 *    limits across the whole design, the rule table of queries, the
 *    entrance each kind may take, and fields that need a repeat.
 * Nothing is repaired. Contrast and what a version needs beyond a draft are
 * completeness (design-completeness.ts).
 */

const L = DESIGN_LIMITS;

export interface DesignCheckOptions {
  /** The options agreed; the contract's unless a test says otherwise. */
  readonly agreedOptions?: readonly RblOption[];
}

export type DesignCheck =
  | { readonly ok: true; readonly design: ReportDesign }
  | { readonly ok: false; readonly problems: readonly DefinitionProblem[] };

const problem = (path: string, message: string): DefinitionProblem => ({
  path,
  message,
});

function sizeProblemOf(value: unknown): DefinitionProblem | null {
  let json: string;
  try {
    json = JSON.stringify(value) ?? '';
  } catch {
    return problem('', 'This is not a report design.');
  }
  return new TextEncoder().encode(json).length > L.designBytes
    ? problem('', `The design is larger than ${L.designBytes / 1024} kB.`)
    : null;
}

/** The fields of version 1 that are not data settings: a design has pages in their place. */
const NOT_DATA = ['schemaVersion', 'blocks', 'parts'];

function dataProblems(
  data: ShapedDesign['data'],
  options: DesignCheckOptions,
): readonly DefinitionProblem[] {
  const stray = Object.keys(data).filter((field) => NOT_DATA.includes(field));
  if (stray.length > 0) {
    return stray.map((field) =>
      problem(`data.${field}`, `"${field}" is not a field of a report design.`),
    );
  }
  const checked = checkDefinition(
    layoutDefinitionOf(data as unknown as ReportDesign['data']),
    options,
  );
  return checked.ok
    ? []
    : checked.problems.map(({ path, message }) =>
        problem(path === '' ? 'data' : `data.${path}`, message),
      );
}

/** The paths of the items whose key an earlier item already has. */
function repeated(
  items: readonly { readonly key: string; readonly path: string }[],
): readonly string[] {
  return items.flatMap((item, at) =>
    items.slice(0, at).some((earlier) => earlier.key === item.key)
      ? [item.path]
      : [],
  );
}

/**
 * The paths of the items whose key is another's with the endings a repeat
 * or a continuation adds (`-2`, `-none`): the keys made when a design is
 * resolved must not meet a key that is written.
 */
function made(
  items: readonly { readonly key: string; readonly path: string }[],
): readonly string[] {
  const ending = /^(-(\d+|none))+$/;
  return items.flatMap((item) =>
    items.some(
      (other) =>
        other !== item &&
        item.key.startsWith(other.key) &&
        ending.test(item.key.slice(other.key.length)),
    )
      ? [item.path]
      : [],
  );
}

function idProblems(
  design: ShapedDesign,
  placed: readonly PlacedBlock[],
): readonly DefinitionProblem[] {
  const pages = design.pages.map((page, at) => ({
    key: page.id,
    path: `pages.${at}.id`,
  }));
  const blocks = placed.map(({ block, path }) => ({
    key: block.id,
    path: `${path}.id`,
  }));
  return [
    ...repeated(pages).map((path) =>
      problem(path, 'Another page of this design has this id.'),
    ),
    ...made(pages).map((path) =>
      problem(
        path,
        'This id is what a repeat or a continuation of another page would be called.',
      ),
    ),
    ...made(blocks).map((path) =>
      problem(
        path,
        'This id is what a repeat of another block would be called.',
      ),
    ),
    ...repeated(blocks).map((path) =>
      problem(path, 'Another block of this design has this id.'),
    ),
  ];
}

function carryProblems(
  page: DesignPage,
  at: number,
): readonly DefinitionProblem[] {
  const carries = page.blocks.flatMap((block, b) =>
    block.carry === null
      ? []
      : [{ key: block.carry.key, path: `pages.${at}.blocks.${b}.carry.key` }],
  );
  return repeated(carries).map((path) =>
    problem(path, 'A carry key may be used once on a page.'),
  );
}

/** A block that pages its rows: comments, or a table or figure with rows to a page. */
const pages = ({ block }: PlacedBlock): boolean =>
  block.kind === 'COMMENTS'
    ? block.perPage !== null
    : (block.kind === 'TABLE' || block.kind === 'FIGURE') &&
      block.perPage !== null;

function pagingProblems(
  placed: readonly PlacedBlock[],
): readonly DefinitionProblem[] {
  return placed.flatMap((each, at) =>
    pages(each) &&
    placed
      .slice(0, at)
      .some((earlier) => earlier.pageIndex === each.pageIndex && pages(earlier))
      ? [
          problem(
            `${each.path}.perPage`,
            'Only one block of a page may run on to continuation pages.',
          ),
        ]
      : [],
  );
}

/** The fields that mean something only under a repeat, and the repeats each needs. */
const FIELD_NEEDS: Readonly<
  Partial<Record<DesignMergeField, readonly RepeatOver[]>>
> = {
  SUBJECT: ['SECTION', 'QUESTION_WITH_COMMENTS', 'RATER_GROUP'],
  SUBJECT_TEXT: ['QUESTION_WITH_COMMENTS'],
  GROUP_RESPONSES: ['RATER_GROUP'],
};

function fieldProblems(
  fields: readonly string[],
  repeat: RepeatOver | null,
  path: string,
): readonly DefinitionProblem[] {
  return [...new Set(fields)].flatMap((name) => {
    const needs = FIELD_NEEDS[name as DesignMergeField];
    return needs === undefined || (repeat !== null && needs.includes(repeat))
      ? []
      : [
          problem(
            path,
            `The field ${name} needs a page or a block that repeats over ${needs.join(' or ')}.`,
          ),
        ];
  });
}

/** The fields a block writes: in a heading's line, in formatted text, as facts. */
function fieldsOf({ block }: PlacedBlock): readonly string[] {
  switch (block.kind) {
    case 'HEADING':
      return fieldsWrittenIn(block.text);
    case 'FACTS':
      return block.facts.map(({ field }) => field);
    case 'RICH_TEXT':
      return block.doc.content.flatMap((part) =>
        (part.type === 'paragraph' || part.type === 'heading'
          ? (part.content ?? [])
          : part.content.flatMap((item) =>
              item.content.flatMap((each) => each.content ?? []),
            )
        ).flatMap((inline) =>
          inline.type === 'field' ? [inline.attrs.name] : [],
        ),
      );
    default:
      return [];
  }
}

function textProblems(
  placed: readonly PlacedBlock[],
): readonly DefinitionProblem[] {
  const sizes = placed.flatMap(({ block, path }) =>
    block.kind === 'RICH_TEXT'
      ? [{ path, size: sizeOfRichText(block.doc) }]
      : [],
  );
  const total = sizes.reduce((sum, { size }) => sum + size.characters, 0);
  return [
    ...sizes.flatMap(({ path, size }) =>
      size.characters > L.richTextCharacters || size.runs > L.richTextRuns
        ? [
            problem(
              `${path}.doc`,
              `A block of text may hold at most ${L.richTextCharacters} characters in ${L.richTextRuns} parts.`,
            ),
          ]
        : [],
    ),
    ...(total > L.richTextCharactersInAll
      ? [
          problem(
            'pages',
            `The text of a design may hold at most ${L.richTextCharactersInAll} characters in all.`,
          ),
        ]
      : []),
  ];
}

function blockProblems(each: PlacedBlock): readonly DefinitionProblem[] {
  const { block, page, path, repeat } = each;
  const found: DefinitionProblem[] = [
    ...entranceProblems(block, path),
    ...fieldProblems(fieldsOf(each), repeat, path),
  ];
  if (block.repeat !== null && page.repeat !== null) {
    found.push(
      problem(
        `${path}.repeat`,
        'A block cannot repeat on a page that repeats itself.',
      ),
    );
  }
  if (
    block.kind === 'TABLE' ||
    block.kind === 'FIGURE' ||
    block.kind === 'BIG_NUMBER'
  ) {
    found.push(
      ...queryProblems(
        block.query,
        {
          kind: block.kind,
          figureType: block.kind === 'FIGURE' ? block.type : undefined,
          extraColumns: block.kind === 'TABLE' ? block.extraColumns : undefined,
          repeat,
        },
        `${path}.query`,
      ),
    );
  }
  if (
    block.kind === 'COMMENTS' &&
    block.questions === 'SUBJECT' &&
    repeat !== 'QUESTION_WITH_COMMENTS'
  ) {
    found.push(
      problem(
        `${path}.questions`,
        'The comments of the subject need a page or a block that repeats over questions with comments.',
      ),
    );
  }
  if (
    block.kind === 'KEY' &&
    (block.variant === 'BANDS') !== (block.bandSchemeKey !== null)
  ) {
    found.push(
      problem(
        `${path}.bandSchemeKey`,
        'A key names a band scheme exactly when it is a key of bands.',
      ),
    );
  }
  return found;
}

/** What the shape cannot say, over a design whose shape and data settings are sound. */
function ruleProblems(design: ShapedDesign): readonly DefinitionProblem[] {
  const placed = blocksOf(design);
  return [
    ...(placed.length > L.blocks
      ? [
          problem(
            'pages',
            `A design may hold at most ${L.blocks} blocks in all.`,
          ),
        ]
      : []),
    ...idProblems(design, placed),
    ...design.pages.flatMap((page, at) => [
      ...carryProblems(page, at),
      ...fieldProblems(
        fieldsWrittenIn(page.name),
        page.repeat?.over ?? null,
        `pages.${at}.name`,
      ),
    ]),
    ...pagingProblems(placed),
    ...textProblems(placed),
    ...placed.flatMap(blockProblems),
  ];
}

/**
 * Checks a design as sent: the design, parsed, or every problem found, each
 * with its path and a plain message.
 */
export function checkDesign(
  value: unknown,
  options: DesignCheckOptions = {},
): DesignCheck {
  const sizeProblem = sizeProblemOf(value);
  if (sizeProblem !== null) {
    return { ok: false, problems: [sizeProblem] };
  }
  const parsed = DESIGN_SCHEMA.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.flatMap(problemsOfIssue),
    };
  }
  const data = dataProblems(parsed.data.data, options);
  if (data.length > 0) {
    return { ok: false, problems: data };
  }
  const rules = ruleProblems(parsed.data);
  if (rules.length > 0) {
    return { ok: false, problems: rules };
  }
  return {
    ok: true,
    design: {
      ...parsed.data,
      // The schema of version 1 has just accepted them, strictly.
      data: parsed.data.data as unknown as ReportDesign['data'],
    },
  };
}
