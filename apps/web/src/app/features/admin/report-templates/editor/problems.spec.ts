import type {
  DefinitionProblem,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import {
  BANDED_DEFINITION,
  STANDARD_DEFINITION,
} from '../testing/templates.testing';
import { addBlock, replaceBlock } from './definition-edits';
import {
  countByPanel,
  localProblems,
  placeOf,
  problemsAt,
  problemsExactlyAt,
  serverProblemsOf,
} from './problems';

describe('where a problem belongs', () => {
  it.each([
    ['blocks.3.title', { panel: 'BLOCKS', block: 3 }],
    ['parts.0.name', { panel: 'BLOCKS', block: null }],
    ['commentsSayingNothing', { panel: 'BLOCKS', block: null }],
    ['copyrightLine', { panel: 'BLOCKS', block: null }],
    ['scoring.combineGroups', { panel: 'FIGURES', block: null }],
    ['display.decimalPlaces', { panel: 'FIGURES', block: null }],
    ['minimums.figures', { panel: 'FIGURES', block: null }],
    [
      'scoring.competencies.0.questions',
      { panel: 'COMPETENCIES', block: null },
    ],
    ['maps.1.name', { panel: 'COMPETENCIES', block: null }],
    ['shortLabels.0.label', { panel: 'COMPETENCIES', block: null }],
    ['bandSets.0.bands.1.lowerBound', { panel: 'BANDS', block: null }],
    ['bandSchemes.0.defaultBandSetKey', { panel: 'BANDS', block: null }],
    ['labels.groups.1.label', { panel: 'LABELS', block: null }],
    ['name', { panel: 'DETAILS', block: null }],
    ['', { panel: 'DETAILS', block: null }],
  ])('%s is in its place', (path, place) => {
    expect(placeOf(path)).toEqual(place);
  });

  it('gives the problems at a setting and beneath it, not those of a neighbour', () => {
    const problems: DefinitionProblem[] = [
      { path: 'blocks.1.title', message: 'A' },
      { path: 'blocks.1', message: 'B' },
      { path: 'blocks.10.title', message: 'C' },
    ];

    expect(problemsAt(problems, 'blocks.1')).toEqual(['A', 'B']);
    expect(problemsAt(problems, 'blocks.1.title')).toEqual(['A']);
  });

  it('counts the problems of each panel for its tab', () => {
    expect(
      countByPanel([
        { path: 'blocks.1.title', message: 'A' },
        { path: 'scoring.competencies.0.name', message: 'B' },
        { path: 'maps.0', message: 'C' },
      ]),
    ).toEqual({
      DETAILS: 0,
      BLOCKS: 1,
      FIGURES: 0,
      COMPETENCIES: 2,
      BANDS: 0,
      LABELS: 0,
    });
  });

  it("takes the server's refusal of a save as problems at their paths in the definition", () => {
    expect(
      serverProblemsOf([
        { path: 'definition.blocks.2.title', message: 'Too long.' },
        { path: 'name', message: 'Taken.' },
        { path: 'definition', message: 'Not a definition.' },
      ]),
    ).toEqual([
      { path: 'blocks.2.title', message: 'Too long.' },
      { path: 'name', message: 'Taken.' },
      { path: '', message: 'Not a definition.' },
    ]);
  });
});

describe('what the form finds itself, as soon as it is typed', () => {
  const at = (
    definition: ReportTemplateDefinition,
    name = 'Team 360 report',
  ) => localProblems(name, definition);

  it('finds nothing wrong with the standard definition', () => {
    expect(at(STANDARD_DEFINITION)).toEqual([]);
  });

  it('asks for a name, and for one of 200 characters at most', () => {
    expect(at(STANDARD_DEFINITION, '  ')).toEqual([
      { path: 'name', message: 'Give the template a name.' },
    ]);
    expect(at(STANDARD_DEFINITION, 'x'.repeat(201))).toEqual([
      { path: 'name', message: 'A name can be up to 200 characters.' },
    ]);
  });

  it('finds a copyright line over 200 characters, or pasted with a line break, beside it, and nothing wrong with a line or with none', () => {
    const withLine = (copyrightLine: string | null) =>
      at({ ...STANDARD_DEFINITION, copyrightLine }).map((p) => p.path);

    expect(withLine('x'.repeat(201))).toEqual(['copyrightLine']);
    expect(withLine('one\ntwo')).toEqual(['copyrightLine']);
    expect(withLine('x'.repeat(200))).toEqual([]);
    expect(withLine(null)).toEqual([]);
    expect(
      at({ ...STANDARD_DEFINITION, copyrightLine: 'one\ntwo' })[0].message,
    ).toBe(
      'A copyright line is one line of up to 200 characters, with no line break.',
    );
  });

  it('asks for a block title of 1 to 120 characters, beside that title', () => {
    const empty = replaceBlock(STANDARD_DEFINITION, 1, {
      kind: 'SUMMARY',
      beside: false,
      title: ' ',
    });
    const long = replaceBlock(STANDARD_DEFINITION, 1, {
      kind: 'SUMMARY',
      beside: false,
      title: 'x'.repeat(121),
    });

    expect(at(empty)).toEqual([
      { path: 'blocks.1.title', message: 'Give this block a title.' },
    ]);
    expect(at(long)).toEqual([
      {
        path: 'blocks.1.title',
        message: 'A title can be up to 120 characters.',
      },
    ]);
  });

  it('asks for the words of a text block', () => {
    const text = addBlock(STANDARD_DEFINITION, 'TEXT');
    const index = text.blocks.length - 2;

    expect(at(text)).toEqual([
      {
        path: `blocks.${index}.text`,
        message: 'Write the text this block shows.',
      },
    ]);
  });

  it('asks for a label for comment counts when they are shown', () => {
    const who = STANDARD_DEFINITION.blocks.findIndex(
      (b) => b.kind === 'WHO_RESPONDED',
    );
    const counted = replaceBlock(STANDARD_DEFINITION, who, {
      kind: 'WHO_RESPONDED',
      beside: false,
      title: 'Who responded',
      commentCounts: true,
      commentLabel: '',
    });

    expect(at(counted)).toEqual([
      {
        path: `blocks.${who}.commentLabel`,
        message: 'Give the comment counts a label.',
      },
    ]);
  });

  it('finds a competency that names no question, and one with no name', () => {
    const own: ReportTemplateDefinition = {
      ...STANDARD_DEFINITION,
      scoring: {
        ...STANDARD_DEFINITION.scoring,
        competencies: [{ key: 'c-1', name: '', questions: [], weight: 1 }],
      },
    };

    expect(at(own)).toEqual([
      {
        path: 'scoring.competencies.0.name',
        message: 'Give this competency a name.',
      },
      {
        path: 'scoring.competencies.0.questions',
        message: 'Choose at least one question for this competency.',
      },
    ]);
  });

  it('finds a band with no label and a band set with no name', () => {
    const banded: ReportTemplateDefinition = {
      ...BANDED_DEFINITION,
      bandSets: [
        {
          ...BANDED_DEFINITION.bandSets[0],
          name: '',
          bands: [
            { label: '', lowerBound: 1, meaning: 'NEITHER' },
            ...BANDED_DEFINITION.bandSets[0].bands.slice(1),
          ],
        },
      ],
    };

    expect(at(banded)).toEqual([
      { path: 'bandSets.0.name', message: 'Give this band set a name.' },
      { path: 'bandSets.0.bands.0.label', message: 'Give this band a label.' },
    ]);
  });
});

describe('problemsExactlyAt, for a message about a whole list', () => {
  const problems: DefinitionProblem[] = [
    { path: 'bandSets.0.bands', message: 'The bands overlap.' },
    { path: 'bandSets.0.bands.0.label', message: 'Give this band a label.' },
    { path: 'bandSets.0.bands.1.label', message: 'Give this band a label.' },
  ];

  it('gives the problems at the path only, so a band’s own problem is not said again under the list', () => {
    expect(problemsExactlyAt(problems, 'bandSets.0.bands')).toEqual([
      'The bands overlap.',
    ]);
    expect(problemsAt(problems, 'bandSets.0.bands')).toHaveLength(3);
  });
});
