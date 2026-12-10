import type { ReviewSessionId } from '@orbit360/contract';
import { NoAnswer } from '../../../core/api/api-failure';
import {
  AS_SELF,
  aLandingPage,
  aReviewSession,
  anEntry,
} from '../testing/assignments.fixture';
import { allSaid, control, said } from '../testing/render';
import { ReviewSessionDoneComponent } from './review-session-done.component';
import {
  LISE,
  NURUL,
  RAJESH,
  REPORTS_TO_RATER,
  TAN,
  aSession,
  submitted,
} from './testing/review-session.fixture';
import { draw, openStore } from './testing/review-session.stub';

function done() {
  const { store, api } = openStore(
    aSession([
      submitted(TAN, 1, 'Tansy Wynn Lowe'),
      submitted(RAJESH, 2, 'Rajesh Keswick'),
      submitted(NURUL, 3, 'Nurul Hartley'),
      submitted(LISE, 4, 'Lise Jo Hurst', REPORTS_TO_RATER),
    ]),
  );
  const fixture = draw(ReviewSessionDoneComponent);
  const host = fixture.nativeElement as HTMLElement;
  return { store, api, fixture, host };
}

afterEach(() => document.body.replaceChildren());

describe('ReviewSessionDoneComponent: once every reviewee is submitted', () => {
  it('says that the feedback for four reviewees has been submitted, when, and that it can no longer be changed', () => {
    const { host } = done();

    expect(said(host.querySelector('h1'))).toBe(
      'Your feedback for four reviewees has been submitted.',
    );
    expect(said(host.querySelector('.lede'))).toBe(
      'Submitted 26 Nov 2026, 10:47. It cannot be changed.',
    );
    expect(said(host.querySelector('.state'))).toBe('Submitted');
  });

  it('lists what was submitted for each reviewee as a count alone, with no sentence on how it will be shown', () => {
    const { host } = done();

    expect(allSaid(host, '.sent b')).toEqual([
      'Tansy Wynn Lowe',
      'Rajesh Keswick',
      'Nurul Hartley',
      'Lise Jo Hurst',
    ]);
    expect(allSaid(host, '.sent .how')).toEqual([
      '12 of 12 required answers',
      '12 of 12 required answers',
      '12 of 12 required answers',
      '12 of 12 required answers',
    ]);
    expect(said(host.querySelector('.sent'))).not.toContain('combined');
    expect(said(host.querySelector('.sent'))).not.toContain('shown');
    expect(
      Array.from(host.querySelectorAll('.sent li'), (li) =>
        li.getAttribute('data-who'),
      ),
    ).toEqual(['1', '2', '3', '4']);
  });

  it('shows the headline at once, and what is left to do when the list of what is asked arrives', () => {
    const { api, fixture, host } = done();

    expect(host.querySelector('h1')).not.toBeNull();
    expect(host.querySelector('aside h2')).toBeNull();
    expect(control(host, 'Back to My feedback').getAttribute('href')).toBe(
      '/survey',
    );

    api.landings[0].next(aLandingPage([anEntry(AS_SELF)]));
    fixture.detectChanges();

    expect(said(host.querySelector('aside h2'))).toBe('One thing left');
    expect(said(host.querySelector('aside .muted'))).toBe(
      'Your self-assessment is due 4 Dec 2026.',
    );
    expect(
      control(host, 'Start self-assessment').getAttribute('href'),
    ).toContain('/survey/assignments/');
  });

  it('leads to another review session that is still to do', () => {
    const { api, fixture, host } = done();
    const other = 'f0000000-0000-4000-8000-000000000002' as ReviewSessionId;

    api.landings[0].next(
      aLandingPage([
        aReviewSession({
          id: other,
          state: 'IN_PROGRESS',
          members: [
            { ...aSession().members[0] },
            { ...aSession().members[1] },
            { ...aSession().members[2] },
          ],
        }),
      ]),
    );
    fixture.detectChanges();

    expect(said(host.querySelector('aside .muted'))).toBe(
      'Your feedback for three reviewees is due 4 Dec 2026.',
    );
    expect(control(host, 'Continue feedback').getAttribute('href')).toBe(
      `/survey/review-sessions/${other}`,
    );
  });

  it('says so when nothing else is asked of the rater', () => {
    const { api, fixture, host } = done();

    api.landings[0].next(aLandingPage([]));
    fixture.detectChanges();

    expect(said(host.querySelector('aside h2'))).toBe(
      'You have submitted everything asked of you.',
    );
    // The one go button is then the way back to My feedback.
    expect(allSaid(host, 'aside .btn')).toEqual(['Back to My feedback']);
  });

  it('never withholds the confirmation when the list cannot be read: only the way back is offered', () => {
    const { api, fixture, host } = done();

    api.landings[0].error(new NoAnswer());
    fixture.detectChanges();

    expect(host.querySelector('h1')).not.toBeNull();
    expect(host.querySelector('aside h2')).toBeNull();
    expect(control(host, 'Back to My feedback')).toBeTruthy();
  });
});
