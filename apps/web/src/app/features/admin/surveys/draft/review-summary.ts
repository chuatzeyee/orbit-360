import type { SurveyDisplayMode } from '@orbit360/contract';
import type { SurveyDraft } from './draft-model';
import type { EditableStep, Problem } from './draft-rules';

/** What the Review step counts. Worked out here from the working copy: the server sends no figure for it. */
export interface ReviewSummary {
  readonly sectionCount: number;
  readonly questionCount: number;
  readonly requiredCount: number;
  readonly displayMode: SurveyDisplayMode;
  /** Each category in the spelling first used, with the number of its questions. */
  readonly categories: readonly {
    readonly name: string;
    readonly count: number;
  }[];
}

export function summaryOf(draft: SurveyDraft): ReviewSummary {
  const questions = draft.sections.flatMap((section) => section.questions);
  // Labels that differ only in letter case or surrounding spaces are one category.
  const categories = new Map<string, { name: string; count: number }>();
  for (const { category } of questions) {
    const name = category.trim();
    if (name === '') {
      continue;
    }
    const held = categories.get(name.toLowerCase());
    categories.set(name.toLowerCase(), {
      name: held?.name ?? name,
      count: (held?.count ?? 0) + 1,
    });
  }
  return {
    sectionCount: draft.sections.length,
    questionCount: questions.length,
    requiredCount: questions.filter((question) => question.isRequired).length,
    displayMode: draft.displayMode,
    categories: [...categories.values()],
  };
}

/** One publishing check of the rule, with its result in words and the step that puts it right. */
export interface PublishingCheck {
  readonly met: boolean;
  readonly words: string;
  readonly step: EditableStep;
}

/**
 * The checks that together say the draft is complete: every item is valid, there is at
 * least one section, and every section has at least one question. The server makes
 * them again when asked to publish.
 */
export function publishingChecksOf(
  draft: SurveyDraft,
  problems: readonly Problem[],
): readonly PublishingCheck[] {
  const invalid = problems.filter((problem) => problem.blocksSave);
  const empty = draft.sections.filter(
    (section) => section.questions.length === 0,
  ).length;
  return [
    {
      met: invalid.length === 0,
      words:
        invalid.length === 0
          ? 'Every item is valid'
          : `${invalid.length} ${invalid.length === 1 ? 'problem' : 'problems'} to fix`,
      step: invalid[0]?.step ?? 'details',
    },
    {
      met: draft.sections.length > 0,
      words:
        draft.sections.length > 0
          ? 'At least one section'
          : 'No sections yet',
      step: 'sections',
    },
    {
      met: empty === 0,
      words:
        empty === 0
          ? 'Every section has a question'
          : `${empty} ${empty === 1 ? 'section has' : 'sections have'} no questions`,
      step: 'questions',
    },
  ];
}
