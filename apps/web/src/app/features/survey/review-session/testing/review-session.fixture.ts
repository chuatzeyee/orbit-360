import type {
  Answer,
  AssignmentId,
  IsoDateTime,
  MultipleChoiceQuestion,
  OptionId,
  QuestionId,
  RatingQuestion,
  ReviewSessionDetail,
  ReviewSessionId,
  ReviewSessionMemberDetail,
  ReviewSessionState,
  SectionId,
  SurveyDefinition,
  SurveyQuestion,
  TextQuestion,
} from '@orbit360/contract';
import { NO_ANSWER, valueOf } from '../../form/answers';
import { progressOf } from '../../form/progress';
import { YEAR_END, assignmentId } from '../../testing/assignments.fixture';

// A review session as the route sends it, for this folder's specs: the four people of
// the worked example on a survey version of twelve required questions.
// Test sources only.

function id<T extends string>(kind: string, n: number): T {
  return `${kind}1000000-0000-4000-8000-${String(n).padStart(12, '0')}` as T;
}

export const SESSION =
  'f0000000-0000-4000-8000-000000000001' as ReviewSessionId;
export const TAN = assignmentId(11);
export const RAJESH = assignmentId(12);
export const NURUL = assignmentId(13);
export const LISE = assignmentId(14);
export const SARAH = assignmentId(15);

export const AT_10_42 = '2026-11-26T02:42:00.000Z' as IsoDateTime;
export const AT_10_47 = '2026-11-26T02:47:00.000Z' as IsoDateTime;

function stars(n: number, text: string): RatingQuestion {
  return {
    id: id<QuestionId>('b', n),
    title: `Statement ${n}`,
    text,
    selfText: `About me: ${text}`,
    category: 'Teamwork',
    isRequired: true,
    type: 'RATING',
    scale: { min: 1, max: 5, step: 1, minLabel: 'Never', maxLabel: 'Always' },
    ratingDisplay: 'STARS',
  };
}

/** Required, stars: the ten statements of the two sections. */
export const STATEMENTS: readonly RatingQuestion[] = [
  stars(1, 'Weighs the evidence before deciding.'),
  stars(2, 'Explains the reasons for a technical choice.'),
  stars(3, 'Knows the limits of their own knowledge.'),
  stars(4, 'Listens to other views before settling on an approach.'),
  stars(5, 'Shares what others need to know without being asked.'),
  stars(6, 'Keeps to what was agreed.'),
  stars(7, 'Gives credit to others.'),
  stars(8, 'Raises a concern early.'),
  stars(9, 'Helps a colleague who is stuck.'),
  stars(10, 'Stays calm under pressure.'),
];

/** Optional. Numbered buttons, 1 to 10. */
export const LIKELY: RatingQuestion = {
  id: id<QuestionId>('b', 21),
  title: 'Demanding project',
  text: 'How likely are you to choose to work with this person on a demanding project?',
  selfText: null,
  category: 'Teamwork',
  isRequired: false,
  type: 'RATING',
  scale: {
    min: 1,
    max: 10,
    step: 1,
    minLabel: 'not at all likely',
    maxLabel: 'certain',
  },
  ratingDisplay: 'NUMERIC',
};

export const OPTION = {
  SAME: id<OptionId>('a', 1),
  ACROSS: id<OptionId>('a', 2),
  MEETINGS: id<OptionId>('a', 3),
  CLEAR: id<OptionId>('a', 4),
  PLANS: id<OptionId>('a', 5),
} as const;

/** Required. One of three options. */
export const PATTERN: MultipleChoiceQuestion = {
  id: id<QuestionId>('b', 11),
  title: 'Working pattern',
  text: 'How have you mostly worked with this person?',
  selfText: null,
  category: 'Teamwork',
  isRequired: true,
  type: 'MCQ',
  allowsMultiple: false,
  options: [
    { id: OPTION.SAME, text: 'On the same project' },
    { id: OPTION.ACROSS, text: 'Across teams' },
    { id: OPTION.MEETINGS, text: 'Only in meetings' },
  ],
};

/** Optional. Any of two options. */
export const STRENGTHS: MultipleChoiceQuestion = {
  id: id<QuestionId>('b', 22),
  title: 'Strengths',
  text: 'Which of these does this person do well?',
  selfText: null,
  category: 'Teamwork',
  isRequired: false,
  type: 'MCQ',
  allowsMultiple: true,
  options: [
    { id: OPTION.CLEAR, text: 'Explains clearly' },
    { id: OPTION.PLANS, text: 'Plans ahead' },
  ],
};

/** Required. A comment. */
export const ONE_THING: TextQuestion = {
  id: id<QuestionId>('b', 12),
  title: 'One thing',
  text: 'What is one thing this person does that makes the team’s work better?',
  selfText: null,
  category: 'Teamwork',
  isRequired: true,
  type: 'TEXT',
};

/** Optional. A comment. */
export const ANYTHING_ELSE: TextQuestion = {
  id: id<QuestionId>('b', 23),
  title: 'Anything else',
  text: 'Is there anything else you would like this person to know?',
  selfText: null,
  category: 'Teamwork',
  isRequired: false,
  type: 'TEXT',
};

export const SECTION_A = id<SectionId>('c', 1);
export const SECTION_B = id<SectionId>('c', 2);

/** Two sections, one at a time; twelve required questions, six in each. */
export const TWELVE: SurveyDefinition = {
  title: 'Team 360',
  description: null,
  displayMode: 'SEQUENTIAL',
  sections: [
    {
      id: SECTION_A,
      name: 'Technical judgement',
      description: 'How each person reasons about the work.',
      questions: [...STATEMENTS.slice(0, 6), LIKELY],
    },
    {
      id: SECTION_B,
      name: 'Working with others',
      description: null,
      questions: [
        ...STATEMENTS.slice(6),
        PATTERN,
        STRENGTHS,
        ONE_THING,
        ANYTHING_ELSE,
      ],
    },
  ],
};

export const TWELVE_ON_ONE_PAGE: SurveyDefinition = {
  ...TWELVE,
  displayMode: 'ALL_AT_ONCE',
};

/** The twelve required questions, in published order. */
export const REQUIRED: readonly SurveyQuestion[] = TWELVE.sections
  .flatMap((section) => section.questions)
  .filter((question) => question.isRequired);

/** A stored answer that counts, of the kind its question takes. */
export function answerTo(question: SurveyQuestion, n = 4): Answer {
  const none = { questionId: question.id, ...NO_ANSWER };
  switch (question.type) {
    case 'RATING':
      return { ...none, numericValue: n };
    case 'MCQ':
      return { ...none, selectedOptionIds: [question.options[0].id] };
    case 'TEXT':
      return { ...none, textValue: 'Clear and kind.' };
  }
}

/** The first `count` required questions, answered. */
export function firstAnswered(count: number): readonly Answer[] {
  return REQUIRED.slice(0, count).map((question) => answerTo(question));
}

const PEER = {
  raterGroupType: 'PEER',
  anonymity: { isAnonymous: true, minimum: 3 },
} as const;

/** One member; a peer in a cycle whose minimum is three unless `extra` says otherwise. */
export function aMember(
  assignment: AssignmentId,
  position: number,
  displayName: string,
  extra: Partial<ReviewSessionMemberDetail> = {},
  survey: SurveyDefinition = TWELVE,
): ReviewSessionMemberDetail {
  const answers = extra.answers ?? [];
  const stored = new Map(answers.map((a) => [a.questionId, valueOf(a)]));
  return {
    assignmentId: assignment,
    position,
    ratee: { displayName, jobTitle: null, division: null },
    ...PEER,
    status: answers.length > 0 ? 'IN_PROGRESS' : 'PENDING',
    submittedAt: null,
    progress: progressOf(survey, (q) => stored.get(q) ?? NO_ANSWER),
    saveCounter: answers.length,
    answers,
    ...extra,
  };
}

/** Lise Jo Hurst reports to the rater: identified feedback. */
export const REPORTS_TO_RATER = {
  raterGroupType: 'MANAGER',
  anonymity: { isAnonymous: false, minimum: null },
} as const;

/** The rater reports to this person: anonymous among the direct reports. */
export const RATERS_MANAGER = {
  raterGroupType: 'DIRECT_REPORT',
  anonymity: { isAnonymous: true, minimum: 3 },
} as const;

function stateOf(
  members: readonly ReviewSessionMemberDetail[],
): ReviewSessionState {
  const submitted = members.filter((m) => m.status === 'SUBMITTED').length;
  if (submitted === members.length) {
    return 'SUBMITTED';
  }
  if (submitted > 0) {
    return 'PARTLY_SUBMITTED';
  }
  return members.some((m) => m.status === 'IN_PROGRESS')
    ? 'IN_PROGRESS'
    : 'NOT_STARTED';
}

/** The four of the worked example, nothing answered, unless `members` are given. */
export function aSession(
  members?: readonly ReviewSessionMemberDetail[],
  extra: Partial<ReviewSessionDetail> = {},
): ReviewSessionDetail {
  const survey = extra.survey ?? TWELVE;
  const held = members ?? [
    aMember(TAN, 1, 'Tansy Wynn Lowe', {}, survey),
    aMember(RAJESH, 2, 'Rajesh Keswick', {}, survey),
    aMember(NURUL, 3, 'Nurul Hartley', {}, survey),
    aMember(LISE, 4, 'Lise Jo Hurst', REPORTS_TO_RATER, survey),
  ];
  const submittedAt = held
    .map((m) => m.submittedAt)
    .filter((at) => at !== null)
    .sort();
  return {
    id: SESSION,
    cycle: YEAR_END,
    surveyTitle: survey.title,
    state: stateOf(held),
    isOverdue: false,
    progress: {
      answered: held.reduce((sum, m) => sum + m.progress.answered, 0),
      required: held.reduce((sum, m) => sum + m.progress.required, 0),
      answeredCount: held.reduce((sum, m) => sum + m.progress.answeredCount, 0),
      questionCount: held.reduce((sum, m) => sum + m.progress.questionCount, 0),
    },
    lastSubmittedAt: submittedAt.at(-1) ?? null,
    lastSavedAt: null,
    survey,
    members: held,
    // No pictures unless a test gives some.
    images: [],
    ...extra,
  };
}

/** A member with every required answer stored and submitted. */
export function submitted(
  assignment: AssignmentId,
  position: number,
  displayName: string,
  extra: Partial<ReviewSessionMemberDetail> = {},
): ReviewSessionMemberDetail {
  return aMember(assignment, position, displayName, {
    answers: firstAnswered(12),
    status: 'SUBMITTED',
    submittedAt: AT_10_47,
    ...extra,
  });
}
