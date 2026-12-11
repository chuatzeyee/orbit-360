import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { said } from '../testing/render';
import { ReviewSessionPage } from './review-session.page';
import {
  SESSION,
  STATEMENTS,
  TWELVE_ON_ONE_PAGE,
  aSession,
} from './testing/review-session.fixture';
import { draw, stubApi } from './testing/review-session.stub';

// The page's one rule on how a question is drawn: a rating question as rows of tick
// scales, every other kind in the frame with its answer grid.

const ALL_FIFTEEN = aSession(undefined, { survey: TWELVE_ON_ONE_PAGE });

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.style.scrollPaddingTop = '';
});

describe('ReviewSessionPage: how a question is drawn', () => {
  it('draws every rating question as rows of tick scales, and the other kinds in the frame', async () => {
    const api = stubApi();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), ...(api.providers as [])],
    });
    const fixture = draw(ReviewSessionPage, { reviewSessionId: SESSION });
    api.opened[0].next(ALL_FIFTEEN);
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('app-instrument-question-block')).toHaveLength(11);
    expect(host.querySelectorAll('app-question-block')).toHaveLength(4);
    expect(host.querySelectorAll('app-answer-cell')).toHaveLength(8);
    expect(said(host.querySelector('app-instrument-question-block h3'))).toContain(
      STATEMENTS[0].text,
    );
    expect(host.querySelector('app-session-bar')).not.toBeNull();
    expect(host.querySelector('app-section-nav')).not.toBeNull();
    expect(host.querySelector('app-review-submit-box')).not.toBeNull();
  });
});
