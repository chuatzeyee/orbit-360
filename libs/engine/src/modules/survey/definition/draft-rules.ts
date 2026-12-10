import {
  SURVEY_LIMITS as L,
  type FieldError,
  type MultipleChoiceQuestionToSave,
  type QuestionToSave,
  type RatingQuestionToSave,
  type SaveSurveyDraftRequest,
  type SectionToSave,
} from '@orbit360/contract';

/**
 * The rules as pure functions: what makes a
 * draft valid. No database and no framework is in them. The
 * save applies them before anything is read, and publishing applies them
 * again to the stored draft.
 *
 * Every number is the contract's (`SURVEY_LIMITS`). A fault is named by its
 * path in the body (`sections.2.questions.0.scale.max`) with a message that
 * states the rule and never repeats the value.
 *
 * A length is counted as the column that stores the text counts it, in
 * UTF-16 units: a character outside the basic plane counts as two.
 */

/** What a save sends of the survey itself: the whole draft, without the edit counter. */
export type DraftContent = Omit<SaveSurveyDraftRequest, 'editCounter'>;

export interface CheckedDraft {
  /**
   * The draft as it is stored: surrounding spaces removed from every text,
   * an optional text made only of spaces made `null`, and each category in
   * the one spelling first used for it in the body.
   */
  readonly draft: DraftContent;
  /** Every breach of the rules; empty for a valid draft. */
  readonly fields: readonly FieldError[];
}

/** Normalises a draft and names every fault of the normalised result. */
export function checkDraft(given: DraftContent): CheckedDraft {
  const draft = withKeptCategories(normalised(given), []);
  return { draft, fields: faultsOf(draft) };
}

/**
 * The draft with every category in the spelling the survey keeps:
 * a spelling in `kept`, which the stored draft already uses, wins; among
 * spellings new to the survey, the first in the order of the body wins.
 * Labels are compared without regard to letter case.
 */
export function withKeptCategories(
  draft: DraftContent,
  kept: readonly string[],
): DraftContent {
  const spellings = [
    ...kept,
    ...draft.sections.flatMap(({ questions }) =>
      questions.map(({ category }) => category),
    ),
  ];
  const keptSpelling = (category: string): string =>
    spellings.find(
      (spelling) => spelling.toLowerCase() === category.toLowerCase(),
    ) ?? category;

  return {
    ...draft,
    sections: draft.sections.map((section) => ({
      ...section,
      questions: section.questions.map((question) => ({
        ...question,
        category: keptSpelling(question.category),
      })),
    })),
  };
}

/** The identifiers of the stored draft, by the kind of item each belongs to. */
export interface StoredIdentifiers {
  readonly sectionIds: ReadonlySet<string>;
  readonly questionIds: ReadonlySet<string>;
  /** The stored question each stored option belongs to, by the option's identifier. */
  readonly questionOfOption: ReadonlyMap<string, string>;
}

/**
 * Every identifier a save states that the stored draft does not hold for an
 * item of that kind: a request can neither choose an identifier
 * nor bring back that of a removed item. A section or a question must name a
 * stored one; a question may sit under another section than before, and
 * moves. An option must name a stored option of the same question.
 */
export function unknownIdentifiers(
  draft: DraftContent,
  stored: StoredIdentifiers,
): FieldError[] {
  return statedIdentifiers(draft)
    .filter(({ kind, id, questionId }) => {
      switch (kind) {
        case 'section':
          return !stored.sectionIds.has(id);
        case 'question':
          return !stored.questionIds.has(id);
        case 'option':
          return stored.questionOfOption.get(id) !== questionId;
      }
    })
    .map(({ kind, path }) => ({
      path,
      message: `This identifier names no ${kind} of the stored draft. Leave it out for a new ${kind}.`,
    }));
}

// ─── Normalising ────────────────────────────────────────────────────────────

const trimmed = (text: string): string => text.trim();
const trimmedOrNull = (text: string | null): string | null =>
  text?.trim() || null;

function normalised(draft: DraftContent): DraftContent {
  return {
    ...draft,
    title: trimmed(draft.title),
    description: trimmedOrNull(draft.description),
    sections: draft.sections.map((section) => ({
      ...section,
      name: trimmed(section.name),
      description: trimmedOrNull(section.description),
      questions: section.questions.map(normalQuestion),
    })),
  };
}

function normalQuestion(question: QuestionToSave): QuestionToSave {
  const texts = {
    title: trimmed(question.title),
    text: trimmed(question.text),
    selfText: trimmedOrNull(question.selfText),
    category: trimmed(question.category),
  };
  switch (question.type) {
    case 'RATING':
      return {
        ...question,
        ...texts,
        scale: {
          ...question.scale,
          minLabel: trimmedOrNull(question.scale.minLabel),
          maxLabel: trimmedOrNull(question.scale.maxLabel),
        },
      };
    case 'MCQ':
      return {
        ...question,
        ...texts,
        options: question.options.map((option) => ({
          ...option,
          text: trimmed(option.text),
        })),
      };
    case 'TEXT':
      return { ...question, ...texts };
  }
}

// ─── The rules ──────────────────────────────────────────────────────────────

const fault = (path: string, message: string): FieldError => ({
  path,
  message,
});

/** A text that must be there: `what` names it in the message. */
function needed(
  path: string,
  text: string,
  maxLength: number,
  what: string,
): FieldError[] {
  return text === ''
    ? [fault(path, `${what} is needed.`)]
    : atMost(path, text, maxLength);
}

function atMost(
  path: string,
  text: string | null,
  maxLength: number,
): FieldError[] {
  return text !== null && text.length > maxLength
    ? [fault(path, `Must be at most ${maxLength} characters.`)]
    : [];
}

function faultsOf(draft: DraftContent): FieldError[] {
  const questionCount = draft.sections.reduce(
    (count, { questions }) => count + questions.length,
    0,
  );
  return [
    ...needed('title', draft.title, L.titleMaxLength, 'A title'),
    ...atMost('description', draft.description, L.descriptionMaxLength),
    ...(draft.sections.length > L.maxSections
      ? [fault('sections', `A survey has at most ${L.maxSections} sections.`)]
      : []),
    ...(questionCount > L.maxQuestions
      ? [
          fault(
            'sections',
            `A survey has at most ${L.maxQuestions} questions across all its sections.`,
          ),
        ]
      : []),
    ...draft.sections.flatMap((section, position) =>
      sectionFaults(section, `sections.${position}`),
    ),
    ...repeatedIdentifiers(draft),
  ];
}

function sectionFaults(section: SectionToSave, path: string): FieldError[] {
  return [
    ...needed(
      `${path}.name`,
      section.name,
      L.sectionNameMaxLength,
      'A section name',
    ),
    ...atMost(
      `${path}.description`,
      section.description,
      L.sectionDescriptionMaxLength,
    ),
    ...section.questions.flatMap((question, position) =>
      questionFaults(question, `${path}.questions.${position}`),
    ),
  ];
}

function questionFaults(question: QuestionToSave, path: string): FieldError[] {
  return [
    ...needed(
      `${path}.title`,
      question.title,
      L.questionTitleMaxLength,
      'A question title',
    ),
    ...needed(
      `${path}.text`,
      question.text,
      L.questionTextMaxLength,
      'The question text',
    ),
    ...atMost(`${path}.selfText`, question.selfText, L.selfTextMaxLength),
    ...needed(
      `${path}.category`,
      question.category,
      L.categoryMaxLength,
      'A category',
    ),
    ...(question.type === 'RATING' ? scaleFaults(question, path) : []),
    ...(question.type === 'MCQ' ? optionFaults(question, path) : []),
  ];
}

/** The rule's lowest value: in range, and the stars' lowest where shown as stars. */
function scaleMinFaults(min: number, stars: boolean, at: string): FieldError[] {
  if (
    !(
      Number.isInteger(min) &&
      min >= L.scaleMinLowest &&
      min <= L.scaleMinHighest
    )
  ) {
    return [
      fault(
        at,
        `The lowest value must be a whole number from ${L.scaleMinLowest} to ${L.scaleMinHighest}.`,
      ),
    ];
  }
  return stars && min !== L.starsScaleMin
    ? [fault(at, `With stars the lowest value must be ${L.starsScaleMin}.`)]
    : [];
}

/** The rule's step: whole, at least the lowest, dividing the range once both ends are right, and the stars' step where shown as stars. */
function scaleStepFaults(
  { min, max, step }: RatingQuestionToSave['scale'],
  stars: boolean,
  at: string,
): FieldError[] {
  const whole = Number.isInteger;
  const minInRange =
    whole(min) && min >= L.scaleMinLowest && min <= L.scaleMinHighest;
  const maxInRange = whole(max) && max > min && max <= L.scaleMaxHighest;
  const stepInRange = whole(step) && step >= L.scaleStepLowest;
  const stepDivides =
    !stepInRange || !minInRange || !maxInRange || (max - min) % step === 0;
  if (!stepInRange || !stepDivides) {
    return [
      fault(
        at,
        `The step must be a whole number of at least ${L.scaleStepLowest} that divides the range exactly.`,
      ),
    ];
  }
  return stars && step !== L.starsScaleStep
    ? [fault(at, `With stars the step must be ${L.starsScaleStep}.`)]
    : [];
}

/** Each of the three numbers is judged once: the stars rule only where the general one holds. */
function scaleFaults(
  question: RatingQuestionToSave,
  path: string,
): FieldError[] {
  const { min, max, minLabel, maxLabel } = question.scale;
  const stars = question.ratingDisplay === 'STARS';
  const maxInRange =
    Number.isInteger(max) && max > min && max <= L.scaleMaxHighest;

  return [
    ...scaleMinFaults(min, stars, `${path}.scale.min`),
    ...(!maxInRange
      ? [
          fault(
            `${path}.scale.max`,
            `The highest value must be a whole number above the lowest and no greater than ${L.scaleMaxHighest}.`,
          ),
        ]
      : []),
    ...scaleStepFaults(question.scale, stars, `${path}.scale.step`),
    ...atMost(`${path}.scale.minLabel`, minLabel, L.scaleLabelMaxLength),
    ...atMost(`${path}.scale.maxLabel`, maxLabel, L.scaleLabelMaxLength),
  ];
}

function optionFaults(
  question: MultipleChoiceQuestionToSave,
  path: string,
): FieldError[] {
  const { options } = question;
  const texts = options.map(({ text }) => text.toLowerCase());
  return [
    ...(options.length < L.minOptions || options.length > L.maxOptions
      ? [
          fault(
            `${path}.options`,
            `A multiple-choice question has between ${L.minOptions} and ${L.maxOptions} options.`,
          ),
        ]
      : []),
    ...options.flatMap(({ text }, position) => [
      ...needed(
        `${path}.options.${position}.text`,
        text,
        L.optionTextMaxLength,
        'The text of an option',
      ),
      ...(text !== '' && texts.indexOf(text.toLowerCase()) !== position
        ? [
            fault(
              `${path}.options.${position}.text`,
              'Each option of a question must have a different text.',
            ),
          ]
        : []),
    ]),
  ];
}

// ─── Identifiers ────────────────────────────────────────────────────────────

interface StatedIdentifier {
  readonly kind: 'section' | 'question' | 'option';
  readonly id: string;
  readonly path: string;
  /** For an option: the identifier its question states, if it states one. */
  readonly questionId?: string;
}

/** Every identifier the body states, in the order of the body. */
function statedIdentifiers(draft: DraftContent): StatedIdentifier[] {
  const all = draft.sections.flatMap((section, s) => [
    { kind: 'section' as const, id: section.id, path: `sections.${s}.id` },
    ...section.questions.flatMap((question, q) => [
      {
        kind: 'question' as const,
        id: question.id,
        path: `sections.${s}.questions.${q}.id`,
      },
      ...(question.type === 'MCQ'
        ? question.options.map((option, o) => ({
            kind: 'option' as const,
            id: option.id,
            path: `sections.${s}.questions.${q}.options.${o}.id`,
            questionId: question.id,
          }))
        : []),
    ]),
  ]);
  return all.flatMap((stated) =>
    stated.id === undefined ? [] : [{ ...stated, id: stated.id }],
  );
}

/** An identifier given twice, named at each place after the first. */
function repeatedIdentifiers(draft: DraftContent): FieldError[] {
  const ids = statedIdentifiers(draft);
  return ids
    .filter(
      ({ id }, position) =>
        ids.findIndex((other) => other.id === id) < position,
    )
    .map(({ path }) =>
      fault(path, 'This identifier is given more than once in the draft.'),
    );
}
