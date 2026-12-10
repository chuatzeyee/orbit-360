/* eslint-disable no-restricted-imports -- this spec reads the engine's own source files, which no engine code may */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * The wall of the design layer, kept by reading its own source. A design is
 * worked out from the report as it is delivered and from nothing behind it:
 * no file here may import stored results, answers or the rule that makes
 * results, and one reader alone (calc/released*.ts) may take the report's
 * cells in hand. Everything else is given released values and markers.
 */

const ROOT = __dirname;

function filesUnder(folder: string): readonly string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return name === 'testing' ? [] : filesUnder(path);
    }
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

const FILES = filesUnder(ROOT).map((path) => ({
  name: relative(ROOT, path).replace(/\\/g, '/'),
  source: readFileSync(path, 'utf8'),
}));

const importsOf = (source: string): readonly string[] =>
  [...source.matchAll(/from\s+'([^']+)'/g)].map(([, path]) => path);

/** What only the builder of a report may read: results as stored, answers, and what makes them. */
const BEHIND_THE_WALL =
  /\/results\/|stored-results|\/response|\/examples\/|report-builder|compute-ratee|shuffle/;

/** The types of the report that hold its cells and its combined figures. */
const CELL_TYPES = [
  'RateeReportDetail',
  'QuestionResults',
  'RatingQuestionResults',
  'ChoiceQuestionResults',
  'TextQuestionResults',
  'RatingCell',
  'ChoiceCell',
  'CommentCell',
  'ReleasedRating',
  'ReleasedChoices',
  'ReleasedComments',
  'CombinedFigures',
  'OverallFigures',
  'CategoryFigures',
  'MapFigures',
  'FigureSet',
  'GroupFigure',
  'ReleasedGroupFigure',
  'ReportGroup',
  'ReportLayout',
];

const THE_ONE_READER = /^calc\/released(-[a-z]+)?\.ts$/;

/**
 * The files besides the one reader that name a type of the report, and
 * why each may: none of them reads a cell.
 */
const NAMED_EXCEPTIONS: Readonly<Record<string, readonly string[]>> = {
  // Hands the report on to the one reader and reads nothing of it.
  'resolve/resolve-design.ts': ['ReportForDesign'],
  // Reads which questions are text questions and which groups the cycle uses.
  'resolve/comments-shown.ts': ['QuestionResults', 'ReportGroup'],
};

/** The types of the report a file takes from the contract, and the report as the one reader's types pass it on. */
function namesIn(source: string): readonly string[] {
  const fromContract = [
    ...source.matchAll(
      /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'@orbit360\/contract'/g,
    ),
  ]
    .map(([, names]) => names)
    .join(' ');
  return [
    ...CELL_TYPES.filter((name) =>
      new RegExp(`\\b${name}\\b`).test(fromContract),
    ),
    ...(/\bReportForDesign\b/.test(source) ? ['ReportForDesign'] : []),
  ];
}

describe('the wall of the design layer', () => {
  it('has files to read', () => {
    expect(FILES.length).toBeGreaterThan(40);
    expect(FILES.some(({ name }) => THE_ONE_READER.test(name))).toBe(true);
  });

  it('imports nothing from behind the wall: no stored result, no answer, no rule of results', () => {
    const found = FILES.flatMap(({ name, source }) =>
      importsOf(source)
        .filter((path) => BEHIND_THE_WALL.test(path))
        .map((path) => `${name} imports ${path}`),
    );
    expect(found).toEqual([]);
  });

  it('lets one reader alone take the cells of a report in hand', () => {
    const found = FILES.filter(
      ({ name }) => !THE_ONE_READER.test(name),
    ).flatMap(({ name, source }) =>
      namesIn(source)
        .filter((type) => !(NAMED_EXCEPTIONS[name] ?? []).includes(type))
        .map((type) => `${name} names ${type}`),
    );
    expect(found).toEqual([]);
  });

  it('keeps the exceptions from reading a cell', () => {
    for (const name of Object.keys(NAMED_EXCEPTIONS)) {
      const file = FILES.find((each) => each.name === name);
      expect(file).toBeDefined();
      expect(file?.source).not.toMatch(/\.cells\b|\.combined\b|\.layout\b/);
    }
  });

  it('gives the resolver the report and never a result as stored', () => {
    const resolver = FILES.find(
      ({ name }) => name === 'resolve/resolve-design.ts',
    );
    expect(resolver?.source).toMatch(
      /export function resolveDesign\(\s*design: ReportDesign,\s*report: ReportForDesign,?\s*\)/,
    );
  });

  it('writes a marker out with its minimum and nothing else', () => {
    const view = readFileSync(
      join(ROOT, '../../../../contract/src/contract/report-design-view.ts'),
      'utf8',
    );
    const withheld = /outcome: 'WITHHELD';([^}]*)}/.exec(view);
    expect(withheld?.[1].replace(/\/\*\*.*?\*\//gs, '').trim()).toBe(
      'readonly minimum: number | null;',
    );
  });
});
