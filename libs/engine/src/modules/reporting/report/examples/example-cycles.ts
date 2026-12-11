import type {
  CycleId,
  MultipleChoiceQuestion,
  OptionId,
  QuestionId,
  RaterGroupType,
  RatingQuestion,
  SurveyDefinition,
  SurveyQuestion,
  SurveyVersionId,
  TextQuestion,
  UserId,
} from '@orbit360/contract';
import type { StoredAnswer } from '../../results/answers';
import type { GroupInput, RateeInput } from '../../results/compute-ratee';
import type { GroupSetting } from '../../results/settings-check';

/**
 * The product's example data: the two
 * example cycles of section 4 of the reporting feature, their variants, and a
 * survey with two scales. A template is previewed on them without any real
 * person's data; the tests use them as inputs to the pure functions and as
 * rows for the database stand-in (`reporting/testing/example-cycles.ts`).
 * The people and every comment are invented.
 */

const idOf = (kind: number, n: number): string =>
  `${String(kind).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const userId = (n: number): UserId => idOf(0, n) as UserId;
export const questionId = (n: number): QuestionId => idOf(1, n) as QuestionId;
export const optionId = (n: number): OptionId => idOf(2, n) as OptionId;
export const cycleId = (n: number): CycleId => idOf(3, n) as CycleId;
export const versionId = (n: number): SurveyVersionId =>
  idOf(4, n) as SurveyVersionId;

/** The people of the design. */
export const PEOPLE = {
  aisha: userId(1),
  farah: userId(2),
  ben: userId(3),
  chet: userId(4),
  devi: userId(5),
  ethan: userId(6),
  gita: userId(7),
  harlan: userId(8),
  imran: userId(9),
  jodie: userId(10),
  kumar: userId(11),
  latha: userId(12),
} as const;
export type PersonName = keyof typeof PEOPLE;

export const DISPLAY_NAMES: Readonly<Record<PersonName, string>> = {
  aisha: 'Aisha Redfern',
  farah: 'Farah Lund',
  ben: 'Ben Thorne',
  chet: 'Chet Wilder',
  devi: 'Devi Norwood',
  ethan: 'Ethan Orme',
  gita: 'Gita Marsh',
  harlan: 'Harlan Jude',
  imran: 'Imran Yardley',
  jodie: 'Jodie Kerr',
  kumar: 'Kumar Penhale',
  latha: 'Latha Rudd',
};

/** Who each person's recorded manager is: Farah manages Aisha, and so on. */
export const MANAGERS: Readonly<Partial<Record<PersonName, PersonName>>> = {
  aisha: 'farah',
  ben: 'aisha',
  chet: 'aisha',
  devi: 'aisha',
  ethan: 'aisha',
  gita: 'ben',
  harlan: 'ben',
};

// ─── Questions ──────────────────────────────────────────────────────────────

export function ratingQuestion(
  n: number,
  given: Partial<Omit<RatingQuestion, 'type' | 'id'>> = {},
): RatingQuestion {
  return {
    id: questionId(n),
    type: 'RATING',
    title: `Rating question ${n}`,
    text: `How well does this person do thing ${n}?`,
    selfText: null,
    category: 'General',
    isRequired: true,
    scale: { min: 1, max: 5, step: 1, minLabel: 'Never', maxLabel: 'Always' },
    ratingDisplay: 'NUMERIC',
    ...given,
  };
}

export function textQuestion(
  n: number,
  given: Partial<Omit<TextQuestion, 'type' | 'id'>> = {},
): TextQuestion {
  return {
    id: questionId(n),
    type: 'TEXT',
    title: `Text question ${n}`,
    text: `What should this person do about thing ${n}?`,
    selfText: null,
    category: 'General',
    isRequired: false,
    ...given,
  };
}

/** A choice question with the options A, B and C, whose identifiers are `optionId(n * 10 + 1)` onwards. */
export function choiceQuestion(
  n: number,
  given: Partial<Omit<MultipleChoiceQuestion, 'type' | 'id'>> = {},
): MultipleChoiceQuestion {
  return {
    id: questionId(n),
    type: 'MCQ',
    title: `Choice question ${n}`,
    text: `Which of these fits thing ${n}?`,
    selfText: null,
    category: 'General',
    isRequired: false,
    allowsMultiple: false,
    options: ['A', 'B', 'C'].map((text, index) => ({
      id: optionId(n * 10 + index + 1),
      text,
    })),
    ...given,
  };
}

export function definitionOf(
  questions: readonly SurveyQuestion[],
): SurveyDefinition {
  return {
    title: 'An example survey',
    description: null,
    displayMode: 'SEQUENTIAL',
    sections: [
      {
        id: idOf(5, 1) as SurveyDefinition['sections'][number]['id'],
        name: 'Everything',
        description: null,
        questions,
      },
    ],
  };
}

// ─── Stored answers ─────────────────────────────────────────────────────────

export const rated = (question: number, value: number): StoredAnswer => ({
  questionId: questionId(question),
  numericValue: value,
  textValue: null,
  selectedOptionIds: null,
});

export const wrote = (question: number, text: string): StoredAnswer => ({
  questionId: questionId(question),
  numericValue: null,
  textValue: text,
  selectedOptionIds: null,
});

/** Chose the options at these positions (1 for A) of `choiceQuestion(question)`. */
export const chose = (
  question: number,
  ...positions: number[]
): StoredAnswer => ({
  questionId: questionId(question),
  numericValue: null,
  textValue: null,
  selectedOptionIds: JSON.stringify(
    positions.map((position) => optionId(question * 10 + position)),
  ),
});

// ─── A cycle, as the tables hold it ─────────────────────────────────────────

export interface ExampleAssignment {
  readonly rater: PersonName;
  readonly ratee: PersonName;
  readonly group: RaterGroupType;
  readonly submitted: boolean;
  readonly answers: readonly StoredAnswer[];
}

export interface ExampleCycle {
  readonly id: CycleId;
  readonly name: string;
  readonly surveyVersionId: SurveyVersionId;
  readonly definition: SurveyDefinition;
  readonly groups: readonly GroupSetting[];
  readonly ratees: readonly PersonName[];
  readonly assignments: readonly ExampleAssignment[];
}

/** One submitted assignment. */
export const submitted = (
  rater: PersonName,
  ratee: PersonName,
  group: RaterGroupType,
  ...answers: StoredAnswer[]
): ExampleAssignment => ({ rater, ratee, group, submitted: true, answers });

/** One assignment that was never submitted, with whatever was saved in it. */
export const notSubmitted = (
  rater: PersonName,
  ratee: PersonName,
  group: RaterGroupType,
  ...answers: StoredAnswer[]
): ExampleAssignment => ({ rater, ratee, group, submitted: false, answers });

/** All four rater groups, with the given minimum for peers and for direct reports. */
export function fourGroups(minimum = 3): GroupSetting[] {
  return [
    { groupType: 'SELF', isAnonymous: false, minResponses: null },
    { groupType: 'MANAGER', isAnonymous: false, minResponses: null },
    { groupType: 'PEER', isAnonymous: true, minResponses: minimum },
    { groupType: 'DIRECT_REPORT', isAnonymous: true, minResponses: minimum },
  ];
}

export function exampleCycle(
  given: Pick<ExampleCycle, 'definition' | 'ratees' | 'assignments'> &
    Partial<ExampleCycle>,
): ExampleCycle {
  return {
    id: cycleId(1),
    name: 'An example cycle',
    surveyVersionId: versionId(1),
    groups: fourGroups(),
    ...given,
  };
}

/** A copy of a cycle with its assignments changed. */
export function withAssignments(
  cycle: ExampleCycle,
  change: (assignments: readonly ExampleAssignment[]) => ExampleAssignment[],
): ExampleCycle {
  return { ...cycle, assignments: change(cycle.assignments) };
}

/**
 * What the inputs reader hands the rule for one ratee: the submitted
 * assignments by rater group, an anonymous group's without its raters.
 */
export function rateeInputOf(
  cycle: ExampleCycle,
  ratee: PersonName,
): RateeInput {
  const groups = cycle.groups.map((setting): GroupInput => {
    const responses = cycle.assignments.filter(
      (assignment) =>
        assignment.submitted &&
        assignment.ratee === ratee &&
        assignment.group === setting.groupType,
    );
    return setting.groupType === 'SELF' || setting.groupType === 'MANAGER'
      ? {
          raterGroupType: setting.groupType,
          responses: responses.map(({ rater, answers }) => ({
            raterId: PEOPLE[rater],
            answers,
          })),
        }
      : {
          raterGroupType: setting.groupType as 'PEER' | 'DIRECT_REPORT',
          minimum: setting.minResponses as number,
          responses: responses.map(({ answers }) => ({ answers })),
        };
  });
  return { rateeId: PEOPLE[ratee], groups };
}

// ─── Cycle A ─────────────────────────────────

/** Communicates clearly: question 1, rated 1 to 5, in the category Communication. */
export const COMMUNICATES_CLEARLY = ratingQuestion(1, {
  title: 'Communicates clearly',
  category: 'Communication',
});
/** What should this person do more of? Question 2, optional text. */
export const DO_MORE_OF = textQuestion(2, {
  title: 'What should this person do more of?',
  category: 'Communication',
});

export const COMMENTS = {
  aishaSelf: 'I should delegate more.',
  reviewerFAboutFirst: 'Share plans with the team earlier.',
  reviewerIAboutFirst: 'More notice before deadlines move.',
  reviewerJAboutFirst: 'Keep the weekly notes going.',
  reviewerKAboutFirst: 'Never submitted, so never counted.',
  reviewerBAboutFirst: 'More time in one-to-ones.',
  reviewerDAboutFirst: 'Say no to more requests.',
  reviewerCAboutFirst: 'Explain decisions when they change.',
  chetSelf: 'I want to present more often.',
  reviewerAAboutSecond: 'Speak up in planning meetings.',
  reviewerDAboutSecond: 'Review code sooner.',
} as const;

export function cycleA(): ExampleCycle {
  return exampleCycle({
    name: 'Cycle A',
    definition: definitionOf([COMMUNICATES_CLEARLY, DO_MORE_OF]),
    ratees: ['aisha', 'devi', 'gita', 'chet'],
    assignments: [
      // About Aisha
      submitted(
        'aisha',
        'aisha',
        'SELF',
        rated(1, 4),
        wrote(2, COMMENTS.aishaSelf),
      ),
      submitted(
        'farah',
        'aisha',
        'MANAGER',
        rated(1, 3),
        wrote(2, COMMENTS.reviewerFAboutFirst),
      ),
      submitted(
        'imran',
        'aisha',
        'PEER',
        rated(1, 2),
        wrote(2, COMMENTS.reviewerIAboutFirst),
      ),
      submitted(
        'jodie',
        'aisha',
        'PEER',
        rated(1, 4),
        wrote(2, COMMENTS.reviewerJAboutFirst),
      ),
      notSubmitted(
        'kumar',
        'aisha',
        'PEER',
        rated(1, 5),
        wrote(2, COMMENTS.reviewerKAboutFirst),
      ),
      submitted(
        'ben',
        'aisha',
        'DIRECT_REPORT',
        rated(1, 4),
        wrote(2, COMMENTS.reviewerBAboutFirst),
      ),
      submitted('chet', 'aisha', 'DIRECT_REPORT', rated(1, 5)),
      submitted(
        'devi',
        'aisha',
        'DIRECT_REPORT',
        rated(1, 3),
        wrote(2, COMMENTS.reviewerDAboutFirst),
      ),
      submitted('ethan', 'aisha', 'DIRECT_REPORT', rated(1, 4)),
      // About Devi
      submitted('devi', 'devi', 'SELF', rated(1, 4)),
      submitted('aisha', 'devi', 'MANAGER', rated(1, 4)),
      submitted('chet', 'devi', 'PEER', rated(1, 5)),
      submitted('ethan', 'devi', 'PEER', rated(1, 3)),
      submitted('latha', 'devi', 'PEER', rated(1, 4)),
      // About Gita
      submitted('gita', 'gita', 'SELF', rated(1, 4)),
      submitted('ben', 'gita', 'MANAGER', rated(1, 5)),
      // About Chet
      submitted(
        'chet',
        'chet',
        'SELF',
        rated(1, 4),
        wrote(2, COMMENTS.chetSelf),
      ),
      submitted(
        'aisha',
        'chet',
        'MANAGER',
        rated(1, 4),
        wrote(2, COMMENTS.reviewerAAboutSecond),
      ),
      submitted(
        'devi',
        'chet',
        'PEER',
        rated(1, 3),
        wrote(2, COMMENTS.reviewerDAboutSecond),
      ),
      notSubmitted('ben', 'chet', 'PEER'),
      notSubmitted('ethan', 'chet', 'PEER'),
    ],
  });
}

/** Cycle A in which Chet has also commented about Aisha, so that three direct reports commented. */
export function cycleAWithThreeDirectReportComments(): ExampleCycle {
  return withAssignments(cycleA(), (assignments) =>
    assignments.map((assignment) =>
      assignment.rater === 'chet' && assignment.ratee === 'aisha'
        ? {
            ...assignment,
            answers: [rated(1, 5), wrote(2, COMMENTS.reviewerCAboutFirst)],
          }
        : assignment,
    ),
  );
}

// ─── Cycle B ─────────────────────────────────

/** Gives useful feedback: question 1, required. */
export const GIVES_USEFUL_FEEDBACK = ratingQuestion(1, {
  title: 'Gives useful feedback',
  category: 'Developing people',
});
/** Develops others: question 2, optional. */
export const DEVELOPS_OTHERS = ratingQuestion(2, {
  title: 'Develops others',
  category: 'Developing people',
  isRequired: false,
});

export function cycleB(): ExampleCycle {
  return exampleCycle({
    id: cycleId(2),
    name: 'Cycle B',
    surveyVersionId: versionId(2),
    definition: definitionOf([GIVES_USEFUL_FEEDBACK, DEVELOPS_OTHERS]),
    ratees: ['ben'],
    assignments: [
      submitted('ben', 'ben', 'SELF', rated(1, 4), rated(2, 4)),
      submitted('aisha', 'ben', 'MANAGER', rated(1, 4), rated(2, 3)),
      submitted('chet', 'ben', 'PEER', rated(1, 4), rated(2, 4)),
      submitted('devi', 'ben', 'PEER', rated(1, 3), rated(2, 2)),
      submitted('ethan', 'ben', 'PEER', rated(1, 5)),
      submitted('gita', 'ben', 'DIRECT_REPORT', rated(1, 4), rated(2, 4)),
      submitted('harlan', 'ben', 'DIRECT_REPORT', rated(1, 5), rated(2, 3)),
    ],
  });
}

// ─── Two scales ───────────────────────────────────────────

/** Plans ahead: question 3, rated 1 to 5, in the category Planning. */
export const PLANS_AHEAD = ratingQuestion(3, {
  title: 'Plans ahead',
  category: 'Planning',
});
/** Overall effectiveness: question 4, rated 1 to 10, the one question off the main scale. */
export const OVERALL_EFFECTIVENESS = ratingQuestion(4, {
  title: 'Overall effectiveness',
  category: 'Overall',
  scale: { min: 1, max: 10, step: 1, minLabel: 'Low', maxLabel: 'High' },
});

/**
 * A cycle whose survey has two scales: two questions rated 1 to 5, the main
 * scale, and one rated 1 to 10, reported on its own. Aisha is its
 * ratee, with every rater group shown.
 */
export function twoScalesCycle(): ExampleCycle {
  const ratings = (a: number, b: number, c: number): StoredAnswer[] => [
    rated(1, a),
    rated(3, b),
    rated(4, c),
  ];
  return exampleCycle({
    id: cycleId(3),
    name: 'Two scales',
    surveyVersionId: versionId(3),
    definition: definitionOf([
      COMMUNICATES_CLEARLY,
      PLANS_AHEAD,
      OVERALL_EFFECTIVENESS,
      DO_MORE_OF,
    ]),
    ratees: ['aisha'],
    assignments: [
      submitted('aisha', 'aisha', 'SELF', ...ratings(4, 4, 8)),
      submitted('farah', 'aisha', 'MANAGER', ...ratings(3, 4, 7)),
      submitted('imran', 'aisha', 'PEER', ...ratings(2, 3, 6)),
      submitted('jodie', 'aisha', 'PEER', ...ratings(4, 5, 9)),
      submitted('kumar', 'aisha', 'PEER', ...ratings(3, 4, 7)),
      submitted('ben', 'aisha', 'DIRECT_REPORT', ...ratings(4, 3, 8)),
      submitted('chet', 'aisha', 'DIRECT_REPORT', ...ratings(5, 4, 9)),
      submitted(
        'devi',
        'aisha',
        'DIRECT_REPORT',
        ...ratings(3, 4, 7),
        wrote(2, COMMENTS.reviewerDAboutFirst),
      ),
    ],
  });
}
