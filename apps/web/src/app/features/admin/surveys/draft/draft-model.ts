import {
  DEFAULT_SURVEY_DISPLAY_MODE,
  type MultipleChoiceQuestionToSave,
  type OptionToSave,
  type QuestionToSave,
  type RatingQuestionToSave,
  type SaveSurveyDraftRequest,
  type SectionToSave,
  type SurveyDefinition,
  type TextQuestionToSave,
} from '@orbit360/contract';
import { uniqueName } from '../../../../shared/ui';

/**
 * The wizard's working copy of what a survey asks: the fields a
 * save sends, taken from the contract's own types, and for each section, question and
 * option a `key` of the browser's own. The key is what selection and focus hold on to.
 * It is the item's identifier once the server has given one, and is never sent.
 */
type Keyed<Item> = Item & { readonly key: string };

export type DraftOption = Keyed<OptionToSave>;
export type DraftRatingQuestion = Keyed<RatingQuestionToSave>;
export type DraftTextQuestion = Keyed<TextQuestionToSave>;
export type DraftChoiceQuestion = Keyed<
  Omit<MultipleChoiceQuestionToSave, 'options'>
> & { readonly options: readonly DraftOption[] };
export type DraftQuestion =
  | DraftRatingQuestion
  | DraftTextQuestion
  | DraftChoiceQuestion;
export type DraftSection = Keyed<Omit<SectionToSave, 'questions'>> & {
  readonly questions: readonly DraftQuestion[];
};
export type SurveyDraft = Omit<
  SaveSurveyDraftRequest,
  'editCounter' | 'sections'
> & { readonly sections: readonly DraftSection[] };

/** A key for an item the server has not seen yet. */
export function newKey(): string {
  return uniqueName('new');
}

/** A survey nobody has typed into yet. */
export function emptyDraft(): SurveyDraft {
  return {
    title: '',
    description: null,
    displayMode: DEFAULT_SURVEY_DISPLAY_MODE,
    sections: [],
  };
}

/** The working copy of a stored draft or a frozen copy: each item keyed by its identifier. */
export function fromDefinition(definition: SurveyDefinition): SurveyDraft {
  return {
    title: definition.title,
    description: definition.description,
    displayMode: definition.displayMode,
    sections: definition.sections.map((section) => ({
      ...section,
      key: section.id,
      questions: section.questions.map((question) =>
        question.type === 'MCQ'
          ? {
              ...question,
              key: question.id,
              options: question.options.map((option) => ({
                ...option,
                key: option.id,
              })),
            }
          : { ...question, key: question.id },
      ),
    })),
  };
}

const text = (value: string): string => value.trim();
const optional = (value: string | null): string | null => value?.trim() || null;
/** `id` is sent for a stored item and left out, not sent empty, for a new one. */
const idOf = <Id>(id: Id | undefined) => (id ? { id } : {});

function questionToSave(question: DraftQuestion): QuestionToSave {
  const common = {
    ...idOf(question.id),
    title: text(question.title),
    text: text(question.text),
    selfText: optional(question.selfText),
    category: text(question.category),
    isRequired: question.isRequired,
  };
  switch (question.type) {
    case 'RATING':
      return {
        ...common,
        type: 'RATING',
        scale: {
          min: question.scale.min,
          max: question.scale.max,
          step: question.scale.step,
          minLabel: optional(question.scale.minLabel),
          maxLabel: optional(question.scale.maxLabel),
        },
        ratingDisplay: question.ratingDisplay,
      };
    case 'TEXT':
      return { ...common, type: 'TEXT' };
    case 'MCQ':
      return {
        ...common,
        type: 'MCQ',
        allowsMultiple: question.allowsMultiple,
        options: question.options.map((option) => ({
          ...idOf(option.id),
          text: text(option.text),
        })),
      };
  }
}

/**
 * The body of the route: the whole draft, questions inside their section, every field
 * sent and nothing defaulted. Texts go as the rule will store
 * them, so that two working copies that would be stored alike give one body.
 */
export function toSaveRequest(
  draft: SurveyDraft,
  editCounter: number,
): SaveSurveyDraftRequest {
  return {
    editCounter,
    title: text(draft.title),
    description: optional(draft.description),
    displayMode: draft.displayMode,
    sections: draft.sections.map((section) => ({
      ...idOf(section.id),
      name: text(section.name),
      description: optional(section.description),
      questions: section.questions.map(questionToSave),
    })),
  };
}

/**
 * The answer to a save lists items in the order they were sent, so each answered item takes the key of the item sent at its place: every
 * identifier becomes the server's while selection and focus stay where they were.
 */
export function withKeysOf(
  sent: SurveyDraft,
  answered: SurveyDraft,
): SurveyDraft {
  return {
    ...answered,
    sections: answered.sections.map((section, s) => {
      const sentSection = sent.sections[s];
      return {
        ...section,
        key: sentSection?.key ?? section.key,
        questions: section.questions.map((question, q) => {
          const sentQuestion = sentSection?.questions[q];
          const key = sentQuestion?.key ?? question.key;
          if (question.type !== 'MCQ') {
            return { ...question, key };
          }
          const sentOptions =
            sentQuestion?.type === 'MCQ' ? sentQuestion.options : [];
          return {
            ...question,
            key,
            options: question.options.map((option, o) => ({
              ...option,
              key: sentOptions[o]?.key ?? option.key,
            })),
          };
        }),
      };
    }),
  };
}
