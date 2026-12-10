import type { Routes } from '@angular/router';
import { FOCUS_MODE } from '../../../core/layout/shell.component';
import { stepGuard } from './step.guard';
import { SurveyDraftStore } from './survey-draft.store';

/**
 * The pages of survey authoring, beneath /admin/surveys. The
 * parent route asks for an administrator; the server refuses everyone else
 * whatever is drawn here.
 *
 * `:surveyId` is an identifier or the word `new`, and both are the one route: when the
 * first save of a new survey puts its identifier in the address, the workspace and its
 * store are kept and nothing entered is lost. The steps and the preview
 * are its children for the same reason: moving between them never lets go of the store,
 * so what has not been saved survives.
 */
export const SURVEY_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Surveys',
    loadComponent: () =>
      import('./list/survey-list.page').then((m) => m.SurveyListPage),
  },
  {
    path: ':surveyId',
    providers: [SurveyDraftStore],
    loadComponent: () =>
      import('./workspace/survey-workspace.component').then(
        (m) => m.SurveyWorkspaceComponent,
      ),
    children: [
      // The survey's own address: on to Details, or to the read-only page.
      { path: '', pathMatch: 'full', canActivate: [stepGuard], children: [] },
      {
        path: 'details',
        title: 'Details',
        canActivate: [stepGuard],
        loadComponent: () =>
          import('./steps/details-step.component').then(
            (m) => m.DetailsStepComponent,
          ),
      },
      {
        path: 'sections',
        title: 'Sections',
        canActivate: [stepGuard],
        loadComponent: () =>
          import('./steps/sections-step.component').then(
            (m) => m.SectionsStepComponent,
          ),
      },
      {
        path: 'questions',
        title: 'Questions',
        canActivate: [stepGuard],
        loadComponent: () =>
          import('./steps/questions-step.component').then(
            (m) => m.QuestionsStepComponent,
          ),
      },
      {
        path: 'review',
        title: 'Review',
        canActivate: [stepGuard],
        loadComponent: () =>
          import('./steps/review-step.component').then(
            (m) => m.ReviewStepComponent,
          ),
      },
      {
        path: 'overview',
        title: 'Survey',
        canActivate: [stepGuard],
        loadComponent: () =>
          import('./workspace/survey-read-only.page').then(
            (m) => m.SurveyReadOnlyPage,
          ),
      },
      {
        path: 'preview',
        title: 'Preview',
        // Shown as the form is answered: without the rail.
        data: { [FOCUS_MODE]: true },
        loadComponent: () =>
          import('./preview/survey-preview.page').then(
            (m) => m.SurveyPreviewPage,
          ),
      },
    ],
  },
];
