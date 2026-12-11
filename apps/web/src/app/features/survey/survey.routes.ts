import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { isAdministrator } from '../../core/layout/navigation';
import { OnboardingService } from '../../core/onboarding/onboarding.service';
import { FOCUS_MODE, WHOLE_WINDOW } from '../../core/layout/shell.component';

// The rater's pages, under /survey, inside the shell and behind the sign-in guard. The addresses are those of addresses.ts. The review sessions feature adds
// one route here for a review session, and nothing else.
/** A member's first arrival on this device is the welcome, once. */
export const welcomeFirst: CanActivateFn = () => {
  const onboarding = inject(OnboardingService);
  const role = inject(SessionService).person()?.role ?? null;
  return onboarding.quiet() ||
    onboarding.memory().welcomed ||
    isAdministrator(role)
    ? true
    : inject(Router).parseUrl('/survey/welcome');
};

export const SURVEY_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'My feedback',
    canActivate: [welcomeFirst],
    loadComponent: () =>
      import('./landing/landing.page').then((m) => m.LandingPage),
  },
  {
    path: 'welcome',
    title: 'Welcome',
    data: { [FOCUS_MODE]: true, [WHOLE_WINDOW]: true },
    loadComponent: () =>
      import('./welcome/welcome.page').then((m) => m.WelcomePage),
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
