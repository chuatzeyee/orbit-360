import { SURVEY_LIMITS } from '@orbit360/contract';
import type {
  DraftChoiceQuestion,
  DraftQuestion,
  DraftRatingQuestion,
  DraftSection,
  SurveyDraft,
} from './draft-model';

/** The four steps of the wizard, in their fixed order. */
export const WIZARD_STEPS = [
  'details',
  'sections',
  'questions',
  'review',
] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];
/** A step on which something can be put right; Review only shows. */
export type EditableStep = Exclude<WizardStep, 'review'>;

/** The plain name of each step, which is also the title its page opens with. */
export const STEP_NAME: Readonly<Record<WizardStep, string>> = {
  details: 'Details',
  sections: 'Sections',
  questions: 'Questions',
  review: 'Review',
};

/** The key a problem carries when it is about the survey itself and not one item of it. */
export const SURVEY_KEY = 'survey';

/**
 * One thing the working copy has wrong, found before anything is sent.
 * These are the rules again, with the server's own numbers
 * (`SURVEY_LIMITS`); the server checks them whatever is found here.
 */
export interface Problem {
  /** The step on which it is put right. */
  readonly step: EditableStep;
  /** The item at fault: its key, or `SURVEY_KEY`. */
  readonly key: string;
  /** The field of the item, as the contract names it: `title`, `scale.max`, `options`. */
  readonly field: string;
  /** Which item, for a list that is not beside it: "Section 2", "Working with others, question 3". */
  readonly where: string;
  /** The rule and what to do, as it is shown beside the field. It never repeats the value. */
  readonly message: string;
  /** A breach of the rules: the draft cannot be saved. Otherwise it is valid and not yet complete. */
  readonly blocksSave: boolean;
  /** The section and the question the item belongs to, where it is one of theirs. */
  readonly sectionKey?: string;
  readonly questionKey?: string;
}

const L = SURVEY_LIMITS;
const figure = (value: number): string => value.toLocaleString('en-GB');
const whole = (value: number): boolean => Number.isInteger(value);

type Found = Omit<Problem, 'step' | 'key' | 'where' | 'blocksSave'>;
const found = (field: string, message: string): Found => ({ field, message });

/** A text that must be there, within its limit. */
function needed(
  field: string,
  value: string,
  max: number,
  missing: string,
  called: string,
): Found[] {
  const length = value.trim().length;
  if (length === 0) {
    return [found(field, missing)];
  }
  return tooLong(field, value, max, called);
}

/** A text that may be left out, within its limit. */
function tooLong(
  field: string,
  value: string | null,
  max: number,
  called: string,
): Found[] {
  return (value ?? '').trim().length > max
    ? [found(field, `Shorten ${called} to ${figure(max)} characters or fewer.`)]
    : [];
}

/** The lowest value: a whole number in range, and the stars' own start when shown as stars. */
function scaleMinFound(min: number, stars: boolean): Found[] {
  if (!whole(min) || min < L.scaleMinLowest || min > L.scaleMinHighest) {
    return [
      found(
        'scale.min',
        `Enter a whole number from ${L.scaleMinLowest} to ${L.scaleMinHighest} as the lowest value.`,
      ),
    ];
  }
  return stars && min !== L.starsScaleMin
    ? [
        found(
          'scale.min',
          `Stars start at ${L.starsScaleMin}. Set the lowest value to ${L.starsScaleMin}, or choose another display.`,
        ),
      ]
    : [];
}

/** The highest value: a whole number above the lowest, within its limit. */
function scaleMaxFound(min: number, max: number): Found[] {
  return !whole(max) || max <= min || max > L.scaleMaxHighest
    ? [
        found(
          'scale.max',
          `Enter a whole number above the lowest value and no greater than ${L.scaleMaxHighest}.`,
        ),
      ]
    : [];
}

/** The step: a whole number that divides the range, and one at a time for stars. */
function scaleStepFound(
  { min, max, step }: DraftRatingQuestion['scale'],
  stars: boolean,
): Found[] {
  // Whether the step divides the range is judged only once the range itself is right.
  const rangeKnown = whole(min) && whole(max) && max > min;
  if (
    !whole(step) ||
    step < L.scaleStepLowest ||
    (rangeKnown && (max - min) % step !== 0)
  ) {
    return [
      found(
        'scale.step',
        `Enter a whole number of at least ${L.scaleStepLowest} that divides the range exactly.`,
      ),
    ];
  }
  return stars && step !== L.starsScaleStep
    ? [
        found(
          'scale.step',
          `Stars go up one at a time. Set the step to ${L.starsScaleStep}, or choose another display.`,
        ),
      ]
    : [];
}

function scaleFound({ scale, ratingDisplay }: DraftRatingQuestion): Found[] {
  const stars = ratingDisplay === 'STARS';
  return [
    ...scaleMinFound(scale.min, stars),
    ...scaleMaxFound(scale.min, scale.max),
    ...scaleStepFound(scale, stars),
    ...tooLong(
      'scale.minLabel',
      scale.minLabel,
      L.scaleLabelMaxLength,
      'the label',
    ),
    ...tooLong(
      'scale.maxLabel',
      scale.maxLabel,
      L.scaleLabelMaxLength,
      'the label',
    ),
  ];
}

function optionCountFound({ options }: DraftChoiceQuestion): Found[] {
  if (options.length < L.minOptions) {
    return [
      found('options', `Add options until there are at least ${L.minOptions}.`),
    ];
  }
  return options.length > L.maxOptions
    ? [
        found(
          'options',
          `A question can have at most ${L.maxOptions} options. Remove one or more.`,
        ),
      ]
    : [];
}

function questionFound(question: DraftQuestion): Found[] {
  return [
    ...needed(
      'title',
      question.title,
      L.questionTitleMaxLength,
      'Enter a title for this question.',
      'the title',
    ),
    ...needed(
      'text',
      question.text,
      L.questionTextMaxLength,
      'Enter the question text.',
      'the question text',
    ),
    ...tooLong(
      'selfText',
      question.selfText,
      L.selfTextMaxLength,
      'the self-assessment wording',
    ),
    ...needed(
      'category',
      question.category,
      L.categoryMaxLength,
      'Enter a category.',
      'the category',
    ),
    ...(question.type === 'RATING' ? scaleFound(question) : []),
    ...(question.type === 'MCQ' ? optionCountFound(question) : []),
  ];
}

/** The problems of each option of one question, in order: its text, and that no other has it. */
function optionsFound(question: DraftChoiceQuestion): Found[][] {
  const seen = new Set<string>();
  return question.options.map((option) => {
    const same = option.text.trim().toLowerCase();
    const repeated = same !== '' && seen.has(same);
    seen.add(same);
    return repeated
      ? [
          found(
            'text',
            'This option is the same as another. Reword one of them.',
          ),
        ]
      : needed(
          'text',
          option.text,
          L.optionTextMaxLength,
          'Enter the text of this option.',
          'the option',
        );
  });
}

function questionProblems(section: DraftSection, sectionAt: string): Problem[] {
  return section.questions.flatMap((question, q) => {
    const where = `${sectionAt}, question ${q + 1}`;
    const base = {
      step: 'questions',
      blocksSave: true,
      sectionKey: section.key,
      questionKey: question.key,
    } as const;
    const ofOptions =
      question.type === 'MCQ'
        ? optionsFound(question).flatMap((list, o) =>
            list.map((problem) => ({
              ...base,
              ...problem,
              key: question.options[o].key,
              where: `${where}, option ${o + 1}`,
            })),
          )
        : [];
    return [
      ...questionFound(question).map((problem) => ({
        ...base,
        ...problem,
        key: question.key,
        where,
      })),
      ...ofOptions,
    ];
  });
}

/** A problem of the survey itself, not of one item of it. */
const ofSurvey = (
  step: EditableStep,
  blocksSave: boolean,
  problem: Found,
): Problem => ({
  ...problem,
  step,
  blocksSave,
  key: SURVEY_KEY,
  where: 'The survey',
});

function detailsProblems(draft: SurveyDraft): Problem[] {
  return [
    ...needed(
      'title',
      draft.title,
      L.titleMaxLength,
      'Enter a title for the survey.',
      'the title',
    ),
    ...tooLong(
      'description',
      draft.description,
      L.descriptionMaxLength,
      'the description',
    ),
  ].map((problem) => ofSurvey('details', true, problem));
}

/** How many sections there are, then what each section has wrong. */
function sectionProblems(draft: SurveyDraft): Problem[] {
  const count = draft.sections.length;
  const ofTheList =
    count === 0
      ? [found('sections', 'Add at least one section.')]
      : count > L.maxSections
        ? [
            found(
              'sections',
              `A survey can have at most ${L.maxSections} sections. Remove one or more.`,
            ),
          ]
        : [];
  const ofEach = draft.sections.flatMap((section, s) =>
    [
      ...needed(
        'name',
        section.name,
        L.sectionNameMaxLength,
        'Enter a name for this section.',
        'the name',
      ),
      ...tooLong(
        'description',
        section.description,
        L.sectionDescriptionMaxLength,
        'the description',
      ),
    ].map(
      (problem): Problem => ({
        ...problem,
        step: 'sections',
        key: section.key,
        where: `Section ${s + 1}`,
        blocksSave: true,
        sectionKey: section.key,
      }),
    ),
  );
  // A draft with no section is valid and can be saved; it is only not complete.
  return [
    ...ofTheList.map((problem) => ofSurvey('sections', count > 0, problem)),
    ...ofEach,
  ];
}

/** How many questions there are, then what each section's questions have wrong, or that it has none. */
function questionListProblems(draft: SurveyDraft): Problem[] {
  const total = draft.sections.reduce(
    (count, section) => count + section.questions.length,
    0,
  );
  const ofTheList =
    total > L.maxQuestions
      ? [
          ofSurvey(
            'questions',
            true,
            found(
              'questions',
              `A survey can have at most ${L.maxQuestions} questions. Remove one or more.`,
            ),
          ),
        ]
      : [];
  const ofEach = draft.sections.flatMap((section, s): Problem[] => {
    const sectionAt = section.name.trim() || `Section ${s + 1}`;
    return section.questions.length === 0
      ? [
          {
            ...found('questions', 'Add at least one question to this section.'),
            step: 'questions',
            key: section.key,
            where: sectionAt,
            blocksSave: false,
            sectionKey: section.key,
          },
        ]
      : questionProblems(section, sectionAt);
  });
  return [...ofTheList, ...ofEach];
}

/** Every breach of the rules in the working copy, in the order of the wizard. */
export function problemsOf(draft: SurveyDraft): readonly Problem[] {
  return [
    ...detailsProblems(draft),
    ...sectionProblems(draft),
    ...questionListProblems(draft),
  ];
}

/** Where a step stands, as the stepper shows it. */
export interface StepState {
  /** Whether the step is valid, so that the next one may open. */
  readonly valid: boolean;
  readonly state: 'todo' | 'done' | 'error';
  /** The state in words, beneath the step's name. */
  readonly note: string;
}

const counted = (count: number, one: string, many = `${one}s`): string =>
  `${figure(count)} ${count === 1 ? one : many}`;

function sectionsNote(problems: readonly Problem[]): string {
  const sections = new Set(problems.map((problem) => problem.key)).size;
  const unnamed = problems.every(
    (problem) =>
      problem.field === 'name' && problem.message.startsWith('Enter'),
  );
  return `${counted(sections, 'section')} ${sections === 1 ? 'needs' : 'need'} ${unnamed ? 'a name' : 'attention'}`;
}

function questionsNote(problems: readonly Problem[]): string {
  const empty = problems.filter((problem) => !problem.blocksSave).length;
  if (empty > 0) {
    return `${counted(empty, 'section')} ${empty === 1 ? 'has' : 'have'} no questions`;
  }
  const keys = new Set(problems.map((problem) => problem.questionKey));
  const untitled = problems.every(
    (problem) =>
      problem.field === 'title' && problem.message.startsWith('Enter'),
  );
  return `${counted(keys.size, 'question')} ${keys.size === 1 ? 'needs' : 'need'} ${untitled ? 'a title' : 'attention'}`;
}

const NOT_STARTED: StepState = {
  valid: false,
  state: 'todo',
  note: 'Not started',
};

function detailsState(
  draft: SurveyDraft,
  problems: readonly Problem[],
): StepState {
  if (problems.length === 0) {
    return { valid: true, state: 'done', note: 'Complete' };
  }
  const untouched =
    draft.title.trim() === '' &&
    !draft.description?.trim() &&
    draft.sections.length === 0;
  if (untouched) {
    return NOT_STARTED;
  }
  const note =
    draft.title.trim() === ''
      ? 'Needs a title'
      : `${counted(problems.length, 'problem')} to fix`;
  return { valid: false, state: 'error', note };
}

/** The state of a step that holds a list: nothing yet, its count when all is well, or what is wrong in words. */
function listState(
  total: number,
  one: string,
  problems: readonly Problem[],
  wrong: (problems: readonly Problem[]) => string,
): StepState {
  if (total === 0) {
    return NOT_STARTED;
  }
  return problems.length === 0
    ? { valid: true, state: 'done', note: counted(total, one) }
    : { valid: false, state: 'error', note: wrong(problems) };
}

/**
 * The state of each step from the working copy and its problems: a
 * step is valid when nothing of its own is wrong and what it must hold is there.
 */
export function stepStatesOf(
  draft: SurveyDraft,
  problems: readonly Problem[],
): Readonly<Record<WizardStep, StepState>> {
  const of = (step: EditableStep) =>
    problems.filter((problem) => problem.step === step);
  const questionTotal = draft.sections.reduce(
    (count, section) => count + section.questions.length,
    0,
  );
  const details = detailsState(draft, of('details'));
  const sections = listState(
    draft.sections.length,
    'section',
    of('sections'),
    sectionsNote,
  );
  const questions = listState(
    questionTotal,
    'question',
    of('questions'),
    questionsNote,
  );
  const complete = details.valid && sections.valid && questions.valid;
  return {
    details,
    sections,
    questions,
    review: {
      valid: complete,
      state: 'todo',
      note: complete ? 'Ready to review' : 'Opens after the other steps',
    },
  };
}

/**
 * Where a path of the server's own points, in words: `sections.2.questions.0.title` is
 * "Section 3, question 1". The server names a field at fault by its place in the body;
 * a path that names no item is the survey's own.
 */
export function whereOfPath(path: string): string {
  const parts = [...path.matchAll(/(sections|questions|options)\.(\d+)/g)].map(
    ([, list, index]) => `${list.slice(0, -1)} ${Number(index) + 1}`,
  );
  const where = parts.join(', ');
  return where ? `${where[0].toUpperCase()}${where.slice(1)}` : 'The survey';
}
