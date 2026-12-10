import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { WIZARD_STEPS, type WizardStep } from './draft/draft-rules';
import { SurveyDraftStore } from './survey-draft.store';

/** The page of a survey that has no draft to edit, and the preview, beside the four steps. */
export const OVERVIEW = 'overview';
export const PREVIEW = 'preview';

/**
 * Where an address beneath a survey leads. The preview opens for
 * any survey. A survey with no draft opens read-only, whatever step was asked for. A step opens only when every step before it is valid; otherwise the
 * first step that is not valid opens in its place. A survey not yet
 * created has only its Details step.
 */
export function placeFor(
  asked: string,
  store: Pick<SurveyDraftStore, 'server' | 'actions' | 'stepStates'>,
): string {
  if (asked === PREVIEW) {
    return PREVIEW;
  }
  if (!store.actions().edit) {
    return OVERVIEW;
  }
  const step: WizardStep =
    WIZARD_STEPS.find((known) => known === asked) ?? 'details';
  if (store.server() === null) {
    return 'details';
  }
  const states = store.stepStates();
  const before = WIZARD_STEPS.slice(0, WIZARD_STEPS.indexOf(step));
  return before.find((earlier) => !states[earlier].valid) ?? step;
}

/**
 * Guards every address beneath a survey. While the survey has not been read it decides
 * nothing: the workspace shows its loading state, draws no form, and settles the place
 * with the same rule once the survey is there.
 */
export const stepGuard: CanActivateFn = (route) => {
  const store = inject(SurveyDraftStore);
  const surveyId = route.parent?.paramMap.get('surveyId') ?? '';
  if (!store.isOpen(surveyId)) {
    return true;
  }
  const asked = route.routeConfig?.path ?? '';
  const place = placeFor(asked, store);
  return (
    place === asked ||
    inject(Router).createUrlTree(['/admin/surveys', surveyId, place])
  );
};
