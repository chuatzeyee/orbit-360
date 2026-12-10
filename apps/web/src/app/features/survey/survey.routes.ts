import type { Routes } from '@angular/router';
import { FOCUS_MODE } from '../../core/layout/shell.component';

// The rater's pages, under /survey, inside the shell and behind the sign-in guard. The addresses are those of addresses.ts. The review sessions feature adds
// one route here for a review session, and nothing else.
export const SURVEY_ROUTES: Routes = [
  {
    path: '',
    title: 'My feedback',
    loadComponent: () =>
      import('./landing/landing.page').then((m) => m.LandingPage),
  },
  {
    path: 'assignments/:assignmentId',
    title: 'Feedback form',
    // Answering a form is the one page without the rail.
    data: { [FOCUS_MODE]: true },
    loadComponent: () =>
      import('./assignment/assignment.page').then((m) => m.AssignmentPage),
  },
  {
    path: 'review-sessions/:reviewSessionId',
    title: 'Give feedback',
    data: { [FOCUS_MODE]: true },
    loadComponent: () =>
      import('./review-session/review-session.page').then(
        (m) => m.ReviewSessionPage,
      ),
  },
  {
    path: 'assignments/:assignmentId/submitted',
    title: 'Feedback submitted',
    loadComponent: () =>
      import('./confirmation/confirmation.page').then(
        (m) => m.ConfirmationPage,
      ),
  },
];
