import type { SurveyStatus } from '@orbit360/contract';

/** What a survey offers where it stands. Each is an action of the rule. */
export interface SurveyActions {
  /** Edit the details, sections, questions, options and order, and save. */
  readonly edit: boolean;
  readonly openReadOnly: boolean;
  readonly preview: boolean;
  /** From the Review step, once the draft is complete. */
  readonly publish: boolean;
  readonly deleteDraft: boolean;
  readonly discardDraft: boolean;
  readonly startDraft: boolean;
  readonly archive: boolean;
  readonly restore: boolean;
  readonly versionHistory: boolean;
  /** Withdraw a version from the offer for new cycles, or return one. */
  readonly changeOffer: boolean;
}

type Situation = 'FIRST_DRAFT' | 'NEW_DRAFT' | 'PUBLISHED' | 'ARCHIVED';

/** Nothing but the preview, which every survey offers. */
const PREVIEW_ONLY: SurveyActions = {
  edit: false,
  openReadOnly: false,
  preview: true,
  publish: false,
  deleteDraft: false,
  discardDraft: false,
  startDraft: false,
  archive: false,
  restore: false,
  versionHistory: false,
  changeOffer: false,
};

/** The rule, one column for each of the four situations of an earlier decision. */
const RULE_3: Readonly<Record<Situation, SurveyActions>> = {
  FIRST_DRAFT: {
    ...PREVIEW_ONLY,
    edit: true,
    publish: true,
    deleteDraft: true,
  },
  NEW_DRAFT: {
    ...PREVIEW_ONLY,
    edit: true,
    publish: true,
    discardDraft: true,
    versionHistory: true,
    changeOffer: true,
  },
  PUBLISHED: {
    ...PREVIEW_ONLY,
    openReadOnly: true,
    startDraft: true,
    archive: true,
    versionHistory: true,
    changeOffer: true,
  },
  ARCHIVED: {
    ...PREVIEW_ONLY,
    openReadOnly: true,
    restore: true,
    versionHistory: true,
  },
};

/** What the list and the wizard may offer for a survey: nothing the rule does not allow. */
export function actionsFor(
  status: SurveyStatus,
  hasDraft: boolean,
): SurveyActions {
  if (status === 'DRAFT') {
    return RULE_3.FIRST_DRAFT;
  }
  if (status === 'ARCHIVED') {
    return RULE_3.ARCHIVED;
  }
  return hasDraft ? RULE_3.NEW_DRAFT : RULE_3.PUBLISHED;
}

const figure = (value: number): string => value.toLocaleString('en-GB');

/**
 * The line under the list's title, from the two figures of the list's own answer: "7 surveys, 2 drafts". It says nothing where there is no survey,
 * because the empty state speaks then.
 */
export function ledeOf(total: number, draftTotal: number): string {
  if (total === 0) {
    return '';
  }
  const surveys = total === 1 ? '1 survey' : `${figure(total)} surveys`;
  const drafts =
    draftTotal === 0
      ? 'no drafts'
      : `${figure(draftTotal)} ${draftTotal === 1 ? 'draft' : 'drafts'}`;
  return total === 1 && draftTotal === 0 ? surveys : `${surveys}, ${drafts}`;
}
