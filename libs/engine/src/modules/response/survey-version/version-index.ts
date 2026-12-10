import type {
  SectionId,
  SurveyDefinition,
  SurveyQuestion,
  SurveySection,
} from '@orbit360/contract';

/** One question of a survey version, with the section it is in. */
export interface IndexedQuestion {
  readonly question: SurveyQuestion;
  readonly sectionId: SectionId;
}

/**
 * What the answer rules and the progress count need of a survey version,
 * worked out once for a request. The questions are the version's own
 * objects: nothing is copied, re-cased or repaired.
 */
export interface VersionIndex {
  /** The sections, in published order. */
  readonly sections: readonly SurveySection[];
  /**
   * Each question by its identifier, in published order. The key is plain
   * text so that an identifier read from a request or from storage can be
   * looked up before it is known to name anything.
   */
  readonly questions: ReadonlyMap<string, IndexedQuestion>;
  /** The required questions, in published order. */
  readonly required: readonly SurveyQuestion[];
}

export function indexOf(definition: SurveyDefinition): VersionIndex {
  const indexed = definition.sections.flatMap((section) =>
    section.questions.map(
      (question): IndexedQuestion => ({ question, sectionId: section.id }),
    ),
  );
  return {
    sections: definition.sections,
    questions: new Map(indexed.map((entry) => [entry.question.id, entry])),
    required: indexed
      .map(({ question }) => question)
      .filter((question) => question.isRequired),
  };
}
