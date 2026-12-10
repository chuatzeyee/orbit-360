import type {
  DefinitionProblem,
  RaterGroupType,
  ReportBlock,
  ReportTemplateDefinition,
  SurveyDefinition,
} from '@orbit360/contract';
import { STANDARD_REPORT_TEMPLATE_DEFINITION as STANDARD } from '../standard-template';
import { changedQuestions, fitProblems, type FitTarget } from './fit';
import {
  BANDS,
  DELIVERING,
  LEADING,
  Q,
  competency,
  definitionWith,
  ids,
  rescaled,
  scale,
  scoredWith,
  sectionId,
  surveyOf,
  withBounds,
} from './testing/definitions';

/**
 * whether a definition fits a survey
 * version (the cycle's, or the latest at publication), and's list
 * of the questions it names that changed between two versions. Each case
 * gives exactly its problems, each at its path.
 */

const ALL_GROUPS: readonly RaterGroupType[] = [
  'SELF',
  'MANAGER',
  'PEER',
  'DIRECT_REPORT',
];

const target = (given: Partial<FitTarget> = {}): FitTarget => ({
  survey: surveyOf(),
  checkedAgainst: null,
  groupsInUse: null,
  ...given,
});
const pathsOf = (problems: readonly DefinitionProblem[]) =>
  problems.map((problem) => problem.path);
const fit = (d: ReportTemplateDefinition, given: Partial<FitTarget> = {}) =>
  pathsOf(fitProblems(d, target(given)));

const qbq = STANDARD.blocks.findIndex((b) => b.kind === 'QUESTION_BY_QUESTION');
const comments = STANDARD.blocks.findIndex((b) => b.kind === 'COMMENTS');

const filtered = (
  filter: Partial<
    Extract<ReportBlock, { kind: 'QUESTION_BY_QUESTION' }>['filter']
  >,
) =>
  definitionWith({
    blocks: STANDARD.blocks.map((b, i) =>
      i === qbq && b.kind === 'QUESTION_BY_QUESTION'
        ? { ...b, filter: { ...b.filter, ...filter } }
        : b,
    ),
  });

const commentsOn = (questionIds: readonly string[]) =>
  definitionWith({
    blocks: STANDARD.blocks.map((b, i) =>
      i === comments && b.kind === 'COMMENTS'
        ? { ...b, questionIds: questionIds as typeof b.questionIds }
        : b,
    ),
  });

const banded = (bandSets = [BANDS]) =>
  definitionWith({
    bandSets,
    bandSchemes: [
      { key: 'scheme', name: 'Bands', defaultBandSetKey: 'main', byMap: [] },
    ],
  });

describe('fit of a definition to a survey version', () => {
  it('the standard fits a survey on 1 to 5 whatever groups the cycle uses', () => {
    expect(fit(STANDARD, { groupsInUse: ALL_GROUPS })).toEqual([]);
    expect(fit(STANDARD, { groupsInUse: ['SELF', 'MANAGER'] })).toEqual([]);
  });

  it('accepts own competencies of main-scale questions', () => {
    const d = scoredWith({
      competencies: [
        competency('developing', 'Developing people', [
          ids.feedback,
          ids.develops,
        ]),
      ],
    });

    expect(fit(d)).toEqual([]);
  });

  describe('questions and sections it names exist with their type', () => {
    it('a competency naming a question the version does not hold', () => {
      const d = scoredWith({
        competencies: [
          competency('a', 'Developing people', [ids.feedback, ids.missing]),
        ],
      });

      const problems = fitProblems(d, target());

      expect(pathsOf(problems)).toEqual([
        'scoring.competencies.0.questions.1.questionId',
      ]);
      expect(problems[0].message).toMatch(/Developing people/);
      expect(problems[0].message).toMatch(/not in the survey version/);
    });

    it('a competency naming a question that is not a rating question', () => {
      const d = scoredWith({
        competencies: [competency('a', 'A', [ids.helps, ids.style])],
      });

      expect(fit(d)).toEqual([
        'scoring.competencies.0.questions.0.questionId',
        'scoring.competencies.0.questions.1.questionId',
      ]);
    });

    it('a section, a category and a comment question that are not in the version', () => {
      expect(fit(filtered({ sectionIds: [LEADING, sectionId(9)] }))).toEqual([
        `blocks.${qbq}.filter.sectionIds.1`,
      ]);
      expect(fit(filtered({ categories: ['Delivery', 'Strategy'] }))).toEqual([
        `blocks.${qbq}.filter.categories.1`,
      ]);
      expect(fit(commentsOn([ids.helps, ids.missing, ids.plans]))).toEqual([
        `blocks.${comments}.questionIds.1`,
        `blocks.${comments}.questionIds.2`,
      ]);
    });

    it('a category renamed in the cycle’s version is the same failure as a missing one, for a general template too', () => {
      const renamed: SurveyDefinition = surveyOf(
        [{ ...Q.feedback, category: 'Growing people' }],
        [Q.plans],
      );

      expect(
        fit(filtered({ categories: ['Developing people'] }), {
          survey: renamed,
        }),
      ).toEqual([`blocks.${qbq}.filter.categories.0`]);
    });

    it('a short label of a question that is not in the version', () => {
      const d = definitionWith({
        shortLabels: [
          { questionId: ids.plans, label: 'Plans' },
          { questionId: ids.missing, label: 'Gone' },
        ],
      });

      expect(fit(d)).toEqual(['shortLabels.1.questionId']);
    });
  });

  describe('main-scale questions only', () => {
    it('refuses a competency question on 1 to 10 in a survey whose main scale is 1 to 5', () => {
      const d = scoredWith({
        competencies: [
          competency('a', 'Recommending', [ids.plans, ids.tenPoint]),
        ],
      });

      const problems = fitProblems(d, target());

      expect(pathsOf(problems)).toEqual([
        'scoring.competencies.0.questions.1.questionId',
      ]);
      expect(problems[0].message).toMatch(
        /a competency can combine only questions on the main scale/,
      );
    });

    it('counts a 0 to 5 question as on the main scale of 1 to 5 once 0 is not applicable', () => {
      const without = scoredWith({
        competencies: [competency('a', 'A', [ids.feedback, ids.zeroToFive])],
      });
      const withNotApplicable = scoredWith({
        competencies: [competency('a', 'A', [ids.feedback, ids.zeroToFive])],
        notApplicable: [{ questionId: ids.zeroToFive, value: 0 }],
      });

      expect(fit(without)).toEqual([
        'scoring.competencies.0.questions.1.questionId',
      ]);
      expect(fit(withNotApplicable)).toEqual([]);
    });
  });

  describe('reversed and not applicable questions', () => {
    it('refuses a not applicable value that is not an end of the scale', () => {
      const d = scoredWith({
        notApplicable: [
          { questionId: ids.plans, value: 3 },
          { questionId: ids.feedback, value: 5 },
        ],
      });

      const problems = fitProblems(d, target());

      expect(pathsOf(problems)).toEqual(['scoring.notApplicable.0.value']);
      expect(problems[0].message).toMatch(/lowest or the highest/);
    });

    it('refuses a reversed or not applicable question that is not a rating question, or not in the version', () => {
      const d = scoredWith({
        reversedQuestionIds: [ids.helps, ids.missing, ids.plans],
        notApplicable: [{ questionId: ids.style, value: 1 }],
      });

      expect(fit(d)).toEqual([
        'scoring.reversedQuestionIds.0',
        'scoring.reversedQuestionIds.1',
        'scoring.notApplicable.0.questionId',
      ]);
    });

    it('refuses a reversed or not applicable question whose scale differs from the version it was checked against', () => {
      const d = scoredWith({
        reversedQuestionIds: [ids.plans],
        notApplicable: [{ questionId: ids.feedback, value: 1 }],
      });

      expect(
        fit(d, { survey: rescaled(scale(1, 7)), checkedAgainst: surveyOf() }),
      ).toEqual([
        'scoring.reversedQuestionIds.0',
        'scoring.notApplicable.0.questionId',
      ]);
      expect(fit(d, { checkedAgainst: surveyOf() })).toEqual([]);
    });
  });

  describe('bands and the gap on the main scale', () => {
    it('accepts bands from the scale’s lowest value', () => {
      expect(fit(banded())).toEqual([]);
    });

    it('refuses a first band that does not start at the scale’s lowest value', () => {
      const problems = fitProblems(banded([withBounds([1.5, 3, 4])]), target());

      expect(pathsOf(problems)).toEqual(['bandSets.0.bands.0.lowerBound']);
      expect(problems[0].message).toMatch(/lowest value of the main scale, 1/);
    });

    it('refuses a band that starts above the scale’s highest value', () => {
      expect(fit(banded([withBounds([1, 3, 6])]))).toEqual([
        'bandSets.0.bands.2.lowerBound',
      ]);
    });

    it('refuses bands written for 1 to 5 bound to a cycle whose main scale is 1 to 7', () => {
      const problems = fitProblems(
        banded(),
        target({ survey: rescaled(scale(1, 7)), checkedAgainst: surveyOf() }),
      );

      expect(pathsOf(problems)).toEqual(['bandSets']);
      expect(problems[0].message).toMatch(/written for another scale/);
    });

    it('refuses bands in a survey version with no rating question', () => {
      const noRatings = surveyOf([Q.helps], [Q.style]);

      expect(fit(banded(), { survey: noRatings })).toEqual(['bandSets']);
    });

    it('refuses a gap threshold wider than the scale', () => {
      const wide = definitionWith({
        gap: { ...STANDARD.gap, threshold: 4.1 },
      });

      expect(fit(wide)).toEqual(['gap.threshold']);
      expect(
        fit(definitionWith({ gap: { ...STANDARD.gap, threshold: 4 } })),
      ).toEqual([]);
    });
  });

  describe('groups the cycle uses', () => {
    const chosen = scoredWith({
      othersGroups: ['MANAGER', 'PEER'],
    });

    it('refuses a group chosen for others that the cycle does not use', () => {
      expect(
        fit(chosen, { groupsInUse: ['SELF', 'MANAGER', 'DIRECT_REPORT'] }),
      ).toEqual(['scoring.othersGroups.1']);
      expect(fit(chosen, { groupsInUse: ALL_GROUPS })).toEqual([]);
    });

    it('refuses a weight for a group the cycle does not use rather than ignoring it', () => {
      const weighted = scoredWith({
        combineGroups: 'GROUP_WEIGHTED',
        groupWeights: [
          { raterGroupType: 'MANAGER', weight: 2 },
          { raterGroupType: 'PEER', weight: 1 },
          { raterGroupType: 'DIRECT_REPORT', weight: 1 },
        ],
      });

      expect(
        fit(weighted, { groupsInUse: ['MANAGER', 'DIRECT_REPORT'] }),
      ).toEqual(['scoring.groupWeights.1.raterGroupType']);
    });

    it('checks no group where there is no cycle, as at publication', () => {
      expect(fit(chosen, { groupsInUse: null })).toEqual([]);
    });
  });
});

describe('the questions changed between two survey versions', () => {
  const named = scoredWith(
    {
      competencies: [competency('a', 'A', [ids.feedback, ids.develops])],
      reversedQuestionIds: [ids.develops],
    },
    { shortLabels: [{ questionId: ids.plans, label: 'Plans' }] },
  );

  it('lists a named question reworded in the later version', () => {
    const later = surveyOf(
      [
        Q.feedback,
        { ...Q.develops, text: 'How well does this person grow others?' },
      ],
      [Q.plans],
    );

    expect(changedQuestions(named, surveyOf(), later)).toEqual([
      { questionId: ids.develops, title: 'Develops others' },
    ]);
  });

  it('lists a named question whose title, self wording, type or scale changed, in the later version’s order, once each', () => {
    const later = surveyOf(
      [
        { ...Q.feedback, scale: scale(1, 7) },
        { ...Q.develops, selfText: 'How well do you grow others?' },
      ],
      [{ ...Q.helps, id: ids.plans, title: 'Plans the work' }],
    );

    expect(changedQuestions(named, surveyOf(), later)).toEqual([
      { questionId: ids.feedback, title: 'Gives useful feedback' },
      { questionId: ids.develops, title: 'Develops others' },
      { questionId: ids.plans, title: 'Plans the work' },
    ]);
  });

  it('leaves out a question not named, one unchanged, and one removed (which fit refuses)', () => {
    const later = surveyOf(
      [Q.feedback],
      [{ ...Q.tenPoint, title: 'Would recommend' }, Q.plans],
    );

    expect(changedQuestions(named, surveyOf(), later)).toEqual([]);
  });

  it('lists nothing for a general template', () => {
    const later = surveyOf([{ ...Q.feedback, title: 'New' }], [Q.plans]);

    expect(changedQuestions(STANDARD, surveyOf(), later)).toEqual([]);
  });

  it('counts a section it names as naming no question', () => {
    const later = surveyOf([{ ...Q.feedback, title: 'New' }], [Q.plans]);

    expect(
      changedQuestions(
        filtered({ sectionIds: [LEADING, DELIVERING] }),
        surveyOf(),
        later,
      ),
    ).toEqual([]);
  });
});
