import { inject } from '@angular/core';
import { DemoAuthProvider } from '../auth/demo/demo-auth.provider';
import type { BackendAnswer, BackendRequest } from '../backend/answers';
import { DemoKeeping } from '../backend/demo-keeping';
import { provideFollowOtherTabs } from '../backend/follow-other-tabs';
import { FixtureFooterToolsComponent } from './fixture-footer-tools.component';
import type { FixtureDoor } from './fixture-seam';

/** The name of the event that says what was answered. */
export const ANSWERED_EVENT = 'orbit360:answered';

/**
 * No answer of the in-browser backend comes back as the request went, so a
 * browser's network panel shows none under the API's address. Each is
 * announced on the document instead: the end-to-end journeys read every
 * answer this way. Nothing in the application listens.
 */
function announced(asked: BackendRequest, answer: BackendAnswer): BackendAnswer {
  if (typeof document !== 'undefined') {
    document.dispatchEvent(
      new CustomEvent(ANSWERED_EVENT, {
        detail: {
          method: asked.method,
          path: asked.path,
          status: answer.status,
          body: answer.body,
        },
      }),
    );
  }
  return answer;
}

/**
 * The door of the test-only build: the in-browser backend on made-up
 * records, signing in by choosing one of its people, and its footer tools.
 * The `fixture` build configuration puts this file in the place of
 * `fixture-door.ts`; the shipped build never reads it.
 */
export const FIXTURE: FixtureDoor = {
  answer(asked) {
    // Called inside the interceptor, so the keeper of "how long it lasts" can be asked for.
    const keeping = inject(DemoKeeping);
    return import('../backend/demo/demo-backend').then(({ answer, lasting }) => {
      const answered = answer(asked);
      // Said before the answer is handed on: a visitor whose browser keeps
      // nothing is told so on the page that the answer draws.
      keeping.lasting.set(lasting());
      return announced(asked, answered);
    });
  },
  authProviders: { DEMO: DemoAuthProvider },
  providers: [provideFollowOtherTabs()],
  footerTools: FixtureFooterToolsComponent,
};
