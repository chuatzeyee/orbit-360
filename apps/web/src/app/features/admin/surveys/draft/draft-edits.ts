import {
  type QuestionType,
  type RatingDisplay,
  type RatingScale,
  SURVEY_LIMITS,
} from '@orbit360/contract';
import {
  type DraftOption,
  type DraftQuestion,
  type DraftRatingQuestion,
  type DraftSection,
  type SurveyDraft,
  newKey,
} from './draft-model';

/**
 * Everything an author can do to the working copy, each as a function that returns a
 * new copy and leaves the one it was given as it was. A new
 * item is given its key by the caller, who then knows where to put focus.
 */
export type Edit = (draft: SurveyDraft) => SurveyDraft;

/** One place up the list, or one place down. */
export type Move = -1 | 1;

/** The highest value of the scale a rating question starts with. */
const NEW_SCALE_MAX = 5;

/** The settings a rating question starts with, and takes when a question becomes one. */
const newRatingSettings = (): Pick<
  DraftRatingQuestion,
  'type' | 'scale' | 'ratingDisplay'
> => ({
  type: 'RATING',
  scale: {
    min: SURVEY_LIMITS.starsScaleMin,
    max: NEW_SCALE_MAX,
    step: SURVEY_LIMITS.starsScaleStep,
    minLabel: null,
    maxLabel: null,
  },
  ratingDisplay: 'STARS',
});

const newOption = (key: string): DraftOption => ({ key, text: '' });

function moved<Item extends { readonly key: string }>(
  items: readonly Item[],
  key: string,
  by: Move,
): readonly Item[] {
  const from = items.findIndex((item) => item.key === key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= items.length) {
    return items;
  }
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

const without = <Item extends { readonly key: string }>(
  items: readonly Item[],
  key: string,
): readonly Item[] => items.filter((item) => item.key !== key);

const inSections =
  (
    change: (sections: readonly DraftSection[]) => readonly DraftSection[],
  ): Edit =>
  (draft) => ({ ...draft, sections: change(draft.sections) });

const inQuestions = (
  change: (questions: readonly DraftQuestion[]) => readonly DraftQuestion[],
): Edit =>
  inSections((sections) =>
    sections.map((section) => ({
      ...section,
      questions: change(section.questions),
    })),
  );

const inQuestion = (
  key: string,
  change: (question: DraftQuestion) => DraftQuestion,
): Edit =>
  inQuestions((questions) =>
    questions.map((question) =>
      question.key === key ? change(question) : question,
    ),
  );

const inOptions = (
  change: (options: readonly DraftOption[]) => readonly DraftOption[],
  questionKey?: string,
): Edit =>
  inQuestions((questions) =>
    questions.map((question) =>
      question.type === 'MCQ' &&
      (questionKey === undefined || question.key === questionKey)
        ? { ...question, options: change(question.options) }
        : question,
    ),
  );

export function setDetails(
  change: Partial<Pick<SurveyDraft, 'title' | 'description' | 'displayMode'>>,
): Edit {
  return (draft) => ({ ...draft, ...change });
}

export function addSection(key: string): Edit {
  return inSections((sections) => [
    ...sections,
    { key, name: '', description: null, questions: [] },
  ]);
}

export function changeSection(
  key: string,
  change: Partial<Pick<DraftSection, 'name' | 'description'>>,
): Edit {
  return inSections((sections) =>
    sections.map((section) =>
      section.key === key ? { ...section, ...change } : section,
    ),
  );
}

export function removeSection(key: string): Edit {
  return inSections((sections) => without(sections, key));
}

export function moveSection(key: string, by: Move): Edit {
  return inSections((sections) => moved(sections, key, by));
}

/** A question just added is a required rating question. */
export function addQuestion(sectionKey: string, key: string): Edit {
  const question: DraftRatingQuestion = {
    key,
    title: '',
    text: '',
    selfText: null,
    category: '',
    isRequired: true,
    ...newRatingSettings(),
  };
  return inSections((sections) =>
    sections.map((section) =>
      section.key === sectionKey
        ? { ...section, questions: [...section.questions, question] }
        : section,
    ),
  );
}

export function changeQuestion(
  key: string,
  change: Partial<
    Pick<
      DraftQuestion,
      'title' | 'text' | 'selfText' | 'category' | 'isRequired'
    >
  >,
): Edit {
  return inQuestion(key, (question) => ({ ...question, ...change }));
}

/** The scale, its end labels and the display of a rating question; nothing for any other. */
export function changeRating(
  key: string,
  change: Partial<RatingScale> & { readonly ratingDisplay?: RatingDisplay },
): Edit {
  const { ratingDisplay, ...scale } = change;
  return inQuestion(key, (question) =>
    question.type === 'RATING'
      ? {
          ...question,
          scale: { ...question.scale, ...scale },
          ratingDisplay: ratingDisplay ?? question.ratingDisplay,
        }
      : question,
  );
}

/**
 * A change of type keeps the question, its identifier and what every question has, and
 * leaves nothing of the old type behind: it takes the settings a question of the new
 * type starts with.
 */
export function changeQuestionType(key: string, type: QuestionType): Edit {
  return inQuestion(key, (question) => {
    if (question.type === type) {
      return question;
    }
    const common = {
      key: question.key,
      ...(question.id ? { id: question.id } : {}),
      title: question.title,
      text: question.text,
      selfText: question.selfText,
      category: question.category,
      isRequired: question.isRequired,
    };
    switch (type) {
      case 'RATING':
        return { ...common, ...newRatingSettings() };
      case 'TEXT':
        return { ...common, type };
      case 'MCQ':
        return {
          ...common,
          type,
          allowsMultiple: false,
          options: Array.from({ length: SURVEY_LIMITS.minOptions }, () =>
            newOption(newKey()),
          ),
        };
    }
  });
}

export function removeQuestion(key: string): Edit {
  return inQuestions((questions) => without(questions, key));
}

export function moveQuestion(key: string, by: Move): Edit {
  return inQuestions((questions) => moved(questions, key, by));
}

export function setAllowsMultiple(key: string, allowsMultiple: boolean): Edit {
  return inQuestion(key, (question) =>
    question.type === 'MCQ' ? { ...question, allowsMultiple } : question,
  );
}

export function addOption(questionKey: string, key: string): Edit {
  return inOptions((options) => [...options, newOption(key)], questionKey);
}

export function changeOption(key: string, text: string): Edit {
  return inOptions((options) =>
    options.map((option) =>
      option.key === key ? { ...option, text } : option,
    ),
  );
}

export function removeOption(key: string): Edit {
  return inOptions((options) => without(options, key));
}

export function moveOption(key: string, by: Move): Edit {
  return inOptions((options) => moved(options, key, by));
}
