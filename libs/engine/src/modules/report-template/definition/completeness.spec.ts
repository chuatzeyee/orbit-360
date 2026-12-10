import type {
  DefinitionProblem,
  ReportBlock,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { STANDARD_REPORT_TEMPLATE_DEFINITION as STANDARD } from '../standard-template';
import { completenessProblems, publicationProblems } from './completeness';
import {
  ADDED,
  BANDS,
  LEADING,
  competency,
  definitionWith,
  ids,
  scoredWith,
  surveyOf,
  withBlock,
} from './testing/definitions';

/**
 * What a definition must
 * hold, by itself, before it can be published. Each case gives exactly its
 * problems, each at its path. What depends on the survey version is fit
 * (fit.spec.ts); publication runs both against the latest version.
 */

const pathsOf = (problems: readonly DefinitionProblem[]) =>
  problems.map((problem) => problem.path);
const survey = (d: ReportTemplateDefinition) =>
  pathsOf(completenessProblems(d, 'SURVEY'));
const general = (d: ReportTemplateDefinition) =>
  pathsOf(completenessProblems(d, 'GENERAL'));

const blocks = STANDARD.blocks;
const WHO = blocks.findIndex((b) => b.kind === 'WHO_RESPONDED');
const LAST = blocks.length - 1;

const developing = competency('developing', 'Developing people', [
  ids.feedback,
  ids.develops,
]);
const delivery = competency('delivery', 'Delivery', [ids.plans]);

const map = (key: string, competencyKeys: readonly string[]) => ({
  key,
  name: `Map ${key}`,
  competencyKeys,
});
const scheme = {
  key: 'scheme',
  name: 'Bands',
  defaultBandSetKey: 'main',
  byMap: [],
};
const banded = (changes: Partial<ReportTemplateDefinition> = {}) =>
  definitionWith({ bandSets: [BANDS], bandSchemes: [scheme], ...changes });

const strengthsByBand = (bandSchemeKey: string): ReportBlock => ({
  kind: 'STRENGTHS_AND_AREAS',
  beside: false,
  title: 'Strengths',
  level: 'COMPETENCY',
  selection: { kind: 'BY_BAND', bandSchemeKey, countsPerMap: false },
});

describe('completeness of a definition', () => {
  it('the standard definition is complete as a general template', () => {
    expect(completenessProblems(STANDARD, 'GENERAL')).toEqual([]);
  });

  it('a competency with no question is the one problem; a template with no comments block is allowed', () => {
    const d = scoredWith(
      {
        competencies: [developing, competency('nothing', 'Leading change', [])],
      },
      { blocks: blocks.filter((b) => b.kind !== 'COMMENTS') },
    );

    const problems = completenessProblems(d, 'SURVEY');

    expect(pathsOf(problems)).toEqual(['scoring.competencies.1.questions']);
    expect(problems[0].message).toMatch(/Leading change/);
    expect(problems[0].message).toMatch(/at least one question/);
  });

  it('lists every problem at once, never only the first', () => {
    const d = scoredWith({
      competencies: [
        competency('a', 'A', []),
        competency('b', 'B', [ids.feedback]),
        competency('b', 'C', [ids.feedback]),
      ],
    });

    expect(survey(d)).toEqual([
      'scoring.competencies.0.questions',
      'scoring.competencies.2.key',
      'scoring.competencies.2.questions.0.questionId',
    ]);
  });

  describe('the head and the two fixed blocks', () => {
    it('refuses a head that is not first, at the first block and at the head', () => {
      const moved = [blocks[1], blocks[0], ...blocks.slice(2)];

      expect(general(definitionWith({ blocks: moved }))).toEqual([
        'blocks.0',
        'blocks.1',
      ]);
    });

    it('refuses a definition with no head', () => {
      expect(general(definitionWith({ blocks: blocks.slice(1) }))).toEqual([
        'blocks.0',
      ]);
    });

    it('refuses a definition with no Who responded', () => {
      const without = blocks.filter((_, i) => i !== WHO);

      expect(general(definitionWith({ blocks: without }))).toEqual(['blocks']);
    });

    it('refuses a definition with no account of anonymity', () => {
      expect(
        general(definitionWith({ blocks: blocks.slice(0, LAST) })),
      ).toEqual(['blocks']);
    });

    it('refuses an account of anonymity that is not last', () => {
      const early = [
        ...blocks.slice(0, 2),
        blocks[LAST],
        ...blocks.slice(2, LAST),
      ];

      expect(general(definitionWith({ blocks: early }))).toEqual(['blocks.2']);
    });

    it('refuses a second block of a kind that cannot repeat, at the second', () => {
      const twice = withBlock({ kind: 'SPREAD', beside: false, title: 'More' });

      expect(general(definitionWith({ blocks: twice }))).toEqual([
        `blocks.${ADDED}`,
      ]);
    });

    it('accepts a second block of a kind that can repeat', () => {
      const twice = withBlock({
        kind: 'TEXT',
        beside: false,
        title: 'Note',
        text: 'Hello',
      });

      expect(general(definitionWith({ blocks: twice }))).toEqual([]);
    });
  });

  describe('competencies', () => {
    it('refuses a competency whose name is only spaces', () => {
      const d = scoredWith({
        competencies: [competency('a', '   ', [ids.feedback])],
      });

      expect(survey(d)).toEqual(['scoring.competencies.0.name']);
    });

    it('refuses a question in two competencies, at its second place', () => {
      const d = scoredWith({
        competencies: [
          developing,
          competency('also', 'Also', [ids.plans, ids.feedback]),
        ],
      });

      const problems = completenessProblems(d, 'SURVEY');

      expect(pathsOf(problems)).toEqual([
        'scoring.competencies.1.questions.1.questionId',
      ]);
      expect(problems[0].message).toMatch(/Developing people/);
    });

    it('refuses a question twice in one competency', () => {
      const d = scoredWith({
        competencies: [competency('a', 'A', [ids.plans, ids.plans])],
      });

      expect(survey(d)).toEqual([
        'scoring.competencies.0.questions.1.questionId',
      ]);
    });
  });

  describe('maps', () => {
    const mapped = (maps: ReportTemplateDefinition['maps']) =>
      scoredWith({ competencies: [developing, delivery] }, { maps });

    it('accepts maps of the template’s own competencies', () => {
      expect(survey(mapped([map('m', ['developing', 'delivery'])]))).toEqual(
        [],
      );
    });

    it('refuses a map with no competency', () => {
      expect(survey(mapped([map('m', [])]))).toEqual(['maps.0.competencyKeys']);
    });

    it('refuses a competency in two maps, and a key that is no competency', () => {
      expect(
        survey(
          mapped([
            map('m', ['developing']),
            map('n', ['developing', 'nowhere']),
          ]),
        ),
      ).toEqual(['maps.1.competencyKeys.0', 'maps.1.competencyKeys.1']);
    });

    it('refuses two maps with one key, and a map name of spaces', () => {
      expect(
        survey(
          mapped([
            map('m', ['developing']),
            { key: 'm', name: ' ', competencyKeys: ['delivery'] },
          ]),
        ),
      ).toEqual(['maps.1.key', 'maps.1.name']);
    });

    it('refuses maps without the template’s own competencies', () => {
      expect(
        survey(definitionWith({ maps: [map('m', ['developing'])] })),
      ).toEqual(['maps']);
    });

    it('refuses By rater group by maps where there are no maps, and a map it names that does not exist', () => {
      const byMaps = (mapKeys: readonly string[] | null): ReportBlock => ({
        kind: 'BY_RATER_GROUP',
        beside: false,
        title: 'By map',
        level: 'MAPS_AND_COMPETENCIES',
        mapKeys,
        showing: 'FIGURES',
        bandSchemeKey: null,
      });

      expect(
        survey(definitionWith({ blocks: withBlock(byMaps(null)) })),
      ).toEqual([`blocks.${ADDED}.level`]);
      expect(
        survey(
          scoredWith(
            { competencies: [developing] },
            {
              maps: [map('m', ['developing'])],
              blocks: withBlock(byMaps(['m', 'x'])),
            },
          ),
        ),
      ).toEqual([`blocks.${ADDED}.mapKeys.1`]);
    });

    it('refuses maps named by a By rater group that is not by maps', () => {
      const d = scoredWith(
        { competencies: [developing] },
        {
          maps: [map('m', ['developing'])],
          blocks: withBlock({
            kind: 'BY_RATER_GROUP',
            beside: false,
            title: 'By group',
            level: 'COMPETENCIES',
            mapKeys: ['m'],
            showing: 'FIGURES',
            bandSchemeKey: null,
          }),
        },
      );

      expect(survey(d)).toEqual([`blocks.${ADDED}.mapKeys`]);
    });

    it('refuses questions under their maps where there are no maps', () => {
      const qbq = blocks.findIndex((b) => b.kind === 'QUESTION_BY_QUESTION');
      const changed = blocks.map((b, i) =>
        i === qbq && b.kind === 'QUESTION_BY_QUESTION'
          ? { ...b, filter: { ...b.filter, competencyQuestionsByMap: true } }
          : b,
      );

      expect(survey(definitionWith({ blocks: changed }))).toEqual([
        `blocks.${qbq}.filter.competencyQuestionsByMap`,
      ]);
    });
  });

  describe('bands and schemes', () => {
    it('accepts a scheme of a band set, named by a legend and by strengths', () => {
      const d = banded({
        blocks: withBlock(strengthsByBand('scheme')),
      });

      expect(survey(d)).toEqual([]);
    });

    it('refuses counts per map where the template has no maps', () => {
      const block = strengthsByBand('scheme');
      const counted =
        block.kind === 'STRENGTHS_AND_AREAS' &&
        block.selection.kind === 'BY_BAND'
          ? { ...block, selection: { ...block.selection, countsPerMap: true } }
          : block;

      expect(survey(banded({ blocks: withBlock(counted) }))).toEqual([
        `blocks.${ADDED}.selection.countsPerMap`,
      ]);
    });

    it('refuses a block that places figures in a scheme the template does not define', () => {
      expect(
        survey(banded({ blocks: withBlock(strengthsByBand('other')) })),
      ).toEqual([`blocks.${ADDED}.selection.bandSchemeKey`]);
      expect(
        survey(
          banded({
            blocks: withBlock({
              kind: 'BAND_LEGEND',
              beside: false,
              title: 'Bands',
              bandSchemeKey: 'other',
            }),
          }),
        ),
      ).toEqual([`blocks.${ADDED}.bandSchemeKey`]);
    });

    it('refuses a scheme naming a band set or a map that does not exist, and a map twice', () => {
      const d = scoredWith(
        { competencies: [developing] },
        {
          maps: [map('m', ['developing'])],
          bandSets: [BANDS],
          bandSchemes: [
            {
              ...scheme,
              defaultBandSetKey: 'none',
              byMap: [
                { mapKey: 'm', bandSetKey: 'main' },
                { mapKey: 'm', bandSetKey: 'main' },
                { mapKey: 'x', bandSetKey: 'gone' },
              ],
            },
          ],
        },
      );

      expect(survey(d)).toEqual([
        'bandSchemes.0.defaultBandSetKey',
        'bandSchemes.0.byMap.1.mapKey',
        'bandSchemes.0.byMap.2.mapKey',
        'bandSchemes.0.byMap.2.bandSetKey',
      ]);
    });

    it('refuses two band sets, or two schemes, with one key', () => {
      const d = banded({
        bandSets: [BANDS, BANDS],
        bandSchemes: [scheme, scheme],
      });

      expect(survey(d)).toEqual(['bandSets.1.key', 'bandSchemes.1.key']);
    });
  });

  describe('a general template names no question and no section', () => {
    it('refuses each place a question or a section can be named', () => {
      const qbq = blocks.findIndex((b) => b.kind === 'QUESTION_BY_QUESTION');
      const comments = blocks.findIndex((b) => b.kind === 'COMMENTS');
      const named = blocks.map((b, i) => {
        if (i === qbq && b.kind === 'QUESTION_BY_QUESTION') {
          return { ...b, filter: { ...b.filter, sectionIds: [LEADING] } };
        }
        if (i === comments && b.kind === 'COMMENTS') {
          return { ...b, questionIds: [ids.helps] };
        }
        return b;
      });
      const d = scoredWith(
        {
          competencies: [developing],
          reversedQuestionIds: [ids.plans],
          notApplicable: [{ questionId: ids.zeroToFive, value: 0 }],
        },
        {
          blocks: named,
          maps: [map('m', ['developing'])],
          shortLabels: [{ questionId: ids.plans, label: 'Plans' }],
        },
      );

      expect(general(d)).toEqual([
        `blocks.${qbq}.filter.sectionIds`,
        `blocks.${comments}.questionIds`,
        'scoring.competencies',
        'scoring.reversedQuestionIds',
        'scoring.notApplicable',
        'maps',
        'shortLabels',
      ]);
      expect(survey(d)).toEqual([]);
    });
  });

  describe('lists that name a question once', () => {
    it('refuses a question reversed twice, two not applicable values for one question and two short labels for one', () => {
      const d = scoredWith(
        {
          reversedQuestionIds: [ids.plans, ids.plans],
          notApplicable: [
            { questionId: ids.zeroToFive, value: 0 },
            { questionId: ids.zeroToFive, value: 5 },
          ],
        },
        {
          shortLabels: [
            { questionId: ids.plans, label: 'Plans' },
            { questionId: ids.plans, label: 'Planning' },
          ],
        },
      );

      expect(survey(d)).toEqual([
        'scoring.reversedQuestionIds.1',
        'scoring.notApplicable.1.questionId',
        'shortLabels.1.questionId',
      ]);
    });
  });

  describe('group weights', () => {
    it('refuses weighted groups with no weights, and weights under another method', () => {
      expect(survey(scoredWith({ combineGroups: 'GROUP_WEIGHTED' }))).toEqual([
        'scoring.groupWeights',
      ]);
      expect(
        survey(
          scoredWith({
            groupWeights: [{ raterGroupType: 'MANAGER', weight: 2 }],
          }),
        ),
      ).toEqual(['scoring.groupWeights']);
    });

    it('refuses a weight for a group that is not in others, and a group of others with no weight', () => {
      const d = scoredWith({
        othersGroups: ['MANAGER', 'DIRECT_REPORT'],
        combineGroups: 'GROUP_WEIGHTED',
        groupWeights: [
          { raterGroupType: 'MANAGER', weight: 2 },
          { raterGroupType: 'PEER', weight: 1 },
        ],
      });

      expect(survey(d)).toEqual([
        'scoring.groupWeights.1.raterGroupType',
        'scoring.groupWeights',
      ]);
    });
  });

  describe('parts', () => {
    const part = (first: number, last: number) => ({
      name: 'Part',
      firstBlockIndex: first,
      lastBlockIndex: last,
    });

    it('accepts parts in order that leave out the head', () => {
      const d = definitionWith({ parts: [part(1, 3), part(4, 6)] });

      expect(general(d)).toEqual([]);
    });

    it('refuses a part with the head, and one past the blocks', () => {
      const d = definitionWith({ parts: [part(0, 2), part(3, LAST + 1)] });

      expect(general(d)).toEqual([
        'parts.0.firstBlockIndex',
        'parts.1.lastBlockIndex',
      ]);
    });

    it('refuses a part that ends before it starts', () => {
      expect(general(definitionWith({ parts: [part(5, 4)] }))).toEqual([
        'parts.0.lastBlockIndex',
      ]);
    });

    it('refuses a part that starts within the one before', () => {
      const d = definitionWith({ parts: [part(1, 4), part(3, 6)] });

      expect(general(d)).toEqual(['parts.1.firstBlockIndex']);
    });

    it('refuses a part name of spaces', () => {
      const d = definitionWith({ parts: [{ ...part(1, 2), name: '  ' }] });

      expect(general(d)).toEqual(['parts.0.name']);
    });
  });
});

describe('the problems of publication: completeness, then fit to the latest survey version', () => {
  it('adds fit against the survey’s latest version for a survey-scoped draft', () => {
    const d = scoredWith({
      competencies: [
        competency('a', 'A', []),
        competency('b', 'Recommending', [ids.tenPoint]),
      ],
    });

    expect(pathsOf(publicationProblems(d, 'SURVEY', surveyOf()))).toEqual([
      'scoring.competencies.0.questions',
      'scoring.competencies.1.questions.0.questionId',
    ]);
  });

  it('checks a general template against no survey version', () => {
    expect(publicationProblems(STANDARD, 'GENERAL', null)).toEqual([]);
  });

  it('refuses a survey-scoped draft when the survey has no published version', () => {
    expect(pathsOf(publicationProblems(STANDARD, 'SURVEY', null))).toEqual([
      '',
    ]);
  });

  it('refuses bands that do not start at the lowest value of the latest version’s main scale', () => {
    const d = banded({
      bandSets: [
        {
          ...BANDS,
          bands: [
            { ...BANDS.bands[0], lowerBound: 2 },
            ...BANDS.bands.slice(1),
          ],
        },
      ],
    });

    expect(pathsOf(publicationProblems(d, 'SURVEY', surveyOf()))).toEqual([
      'bandSets.0.bands.0.lowerBound',
    ]);
  });
});
