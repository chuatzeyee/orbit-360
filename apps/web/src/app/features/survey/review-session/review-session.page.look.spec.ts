import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ReviewSessionDetail } from '@orbit360/contract';
import { LOOK_KEY, type Look } from '../../../core/theme/look.service';
import { said } from '../testing/render';
import { ReviewSessionPage } from './review-session.page';
import {
  SESSION,
  STATEMENTS,
  TWELVE_ON_ONE_PAGE,
  aSession,
} from './testing/review-session.fixture';
import { draw, stubApi } from './testing/review-session.stub';

// The page's one branch on the look: each question is drawn in the composition of
// the look in force. The look is read from the browser before the service starts.

/** The page under a look, with the review session of `detail` open. */
async function pageUnder(look: Look | null, detail: ReviewSessionDetail) {
  if (look) localStorage.setItem(LOOK_KEY, look);
  else localStorage.removeItem(LOOK_KEY);
  const api = stubApi();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), ...(api.providers as [])],
  });
  const fixture = draw(ReviewSessionPage, { reviewSessionId: SESSION });
  api.opened[0].next(detail);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const ALL_FIFTEEN = aSession(undefined, { survey: TWELVE_ON_ONE_PAGE });

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.style.scrollPaddingTop = '';
  document.documentElement.removeAttribute('data-look');
  localStorage.removeItem(LOOK_KEY);
});

describe('ReviewSessionPage: the look', () => {
  it('under Instrument draws every rating question as rows of tick scales, and the other kinds as before', async () => {
    const host = await pageUnder('instrument', ALL_FIFTEEN);

    expect(host.querySelectorAll('app-instrument-question-block')).toHaveLength(11);
    expect(host.querySelectorAll('app-question-block')).toHaveLength(4);
    expect(host.querySelectorAll('app-answer-cell')).toHaveLength(8);
    expect(said(host.querySelector('app-instrument-question-block h3'))).toContain(
      STATEMENTS[0].text,
    );
    // The session bar, the sections and the submit box are the same under either look.
    expect(host.querySelector('app-session-bar')).not.toBeNull();
    expect(host.querySelector('app-section-nav')).not.toBeNull();
    expect(host.querySelector('app-review-submit-box')).not.toBeNull();
  });

  it('under Luminous draws every question in the frame with its answer grid, as before', async () => {
    const host = await pageUnder('luminous', ALL_FIFTEEN);

    expect(host.querySelectorAll('app-question-block')).toHaveLength(15);
    expect(host.querySelectorAll('app-instrument-question-block')).toHaveLength(0);
  });

  it('with no look stored draws Luminous', async () => {
    const host = await pageUnder(null, ALL_FIFTEEN);

    expect(host.querySelectorAll('app-question-block')).toHaveLength(15);
    expect(host.querySelectorAll('app-instrument-question-block')).toHaveLength(0);
  });
});
