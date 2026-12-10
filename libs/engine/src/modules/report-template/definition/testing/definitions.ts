import type {
  BandSetDefinition,
  CompetencyDefinition,
  RatingQuestion,
  RatingScale,
  ReportBlock,
  ReportTemplateDefinition,
  SectionId,
  SurveyDefinition,
  SurveyQuestion,
} from '@orbit360/contract';
import {
  choiceQuestion,
  questionId,
  ratingQuestion,
  textQuestion,
} from '../../../reporting/testing/example-cycles';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../standard-template';

/**
 * TEST SUPPORT ONLY: definitions and survey versions for the specs of
 * completeness and fit. Every name is invented.
 */

export const sectionId = (n: number): SectionId =>
  `00000005-0000-4000-8000-${String(n).padStart(12, '0')}` as SectionId;

export const LEADING = sectionId(1);
export const DELIVERING = sectionId(2);

export const ONE_TO_FIVE: RatingScale = {
  min: 1,
  max: 5,
  step: 1,
  minLabel: null,
  maxLabel: null,
};
export const scale = (min: number, max: number): RatingScale => ({
  ...ONE_TO_FIVE,
  min,
  max,
});

/** Questions 1 to 3 on 1 to 5 in two categories, 4 on 1 to 10, 5 text, 6 choice, 7 on 0 to 5. */
export const Q = {
  feedback: ratingQuestion(1, {
    title: 'Gives useful feedback',
    category: 'Developing people',
    scale: ONE_TO_FIVE,
  }),
  develops: ratingQuestion(2, {
    title: 'Develops others',
    category: 'Developing people',
    scale: ONE_TO_FIVE,
  }),
  plans: ratingQuestion(3, {
    title: 'Plans the work',
    category: 'Delivery',
    scale: ONE_TO_FIVE,
  }),
  tenPoint: ratingQuestion(4, {
    title: 'Likely to recommend',
    category: 'Delivery',
    scale: scale(1, 10),
  }),
  helps: textQuestion(5, { title: 'What helps most?' }),
  style: choiceQuestion(6, { title: 'Working style' }),
  zeroToFive: ratingQuestion(7, {
    title: 'Coaches the team',
    category: 'Developing people',
    scale: scale(0, 5),
  }),
} as const;

export const ids = {
  feedback: questionId(1),
  develops: questionId(2),
  plans: questionId(3),
  tenPoint: questionId(4),
  helps: questionId(5),
  style: questionId(6),
  zeroToFive: questionId(7),
  missing: questionId(99),
};

/** A survey version in two sections, the first three questions first. */
export function surveyOf(
  first: readonly SurveyQuestion[] = [Q.feedback, Q.develops, Q.zeroToFive],
  second: readonly SurveyQuestion[] = [Q.plans, Q.tenPoint, Q.helps, Q.style],
): SurveyDefinition {
  return {
    title: 'Team example',
    description: null,
    displayMode: 'SEQUENTIAL',
    sections: [
      {
        id: LEADING,
        name: 'Leading others',
        description: null,
        questions: first,
      },
      {
        id: DELIVERING,
        name: 'Getting things done',
        description: null,
        questions: second,
      },
    ],
  };
}

/** The same survey with every 1 to 5 question moved to `onto`. */
export function rescaled(onto: RatingScale): SurveyDefinition {
  const move = (q: SurveyQuestion): SurveyQuestion =>
    q.type === 'RATING' && q.scale.max === 5 && q.scale.min === 1
      ? ({ ...q, scale: onto } as RatingQuestion)
      : q;
  const base = surveyOf();
  return {
    ...base,
    sections: base.sections.map((s) => ({
      ...s,
      questions: s.questions.map(move),
    })),
  };
}

export const competency = (
  key: string,
  name: string,
  questionIds: readonly string[],
): CompetencyDefinition => ({
  key,
  name,
  weight: 1,
  questions: questionIds.map((id) => ({
    questionId: id as CompetencyDefinition['questions'][number]['questionId'],
    weight: 1,
  })),
});

/** Bands from 1.0, 3.0 and 4.0 on 1 to 5. */
export const BANDS: BandSetDefinition = {
  key: 'main',
  name: 'Main bands',
  direction: 'HIGHER_IS_FAVOURABLE',
  bands: [
    { label: 'Development need', lowerBound: 1, meaning: 'AREA_TO_DEVELOP' },
    { label: 'Effective', lowerBound: 3, meaning: 'NEITHER' },
    { label: 'Strength', lowerBound: 4, meaning: 'STRENGTH' },
  ],
};

export const withBounds = (bounds: readonly number[]): BandSetDefinition => ({
  ...BANDS,
  bands: BANDS.bands.map((band, i) => ({ ...band, lowerBound: bounds[i] })),
});

/** The standard definition with the changes given. */
export function definitionWith(
  changes: Partial<ReportTemplateDefinition> = {},
): ReportTemplateDefinition {
  return { ...STANDARD_REPORT_TEMPLATE_DEFINITION, ...changes };
}

/** The standard definition with its scoring changed. */
export function scoredWith(
  changes: Partial<ReportTemplateDefinition['scoring']>,
  rest: Partial<ReportTemplateDefinition> = {},
): ReportTemplateDefinition {
  return definitionWith({
    ...rest,
    scoring: { ...STANDARD_REPORT_TEMPLATE_DEFINITION.scoring, ...changes },
  });
}

/** The standard's blocks with `block` put before the account of anonymity. */
export function withBlock(block: ReportBlock): readonly ReportBlock[] {
  const blocks = STANDARD_REPORT_TEMPLATE_DEFINITION.blocks;
  return [...blocks.slice(0, -1), block, blocks[blocks.length - 1]];
}

/** The index `withBlock` gives the block it adds. */
export const ADDED = STANDARD_REPORT_TEMPLATE_DEFINITION.blocks.length - 1;
