import type {
  DateOnly,
  LandingPage as Answer,
  ReviewSessionMemberSummary,
  ReviewSessionSummary,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { AssignmentsApi } from '../data/assignments.api';
import {
  AS_SELF,
  AT_14_30,
  TODAY,
  aLandingPage,
  aReviewSession,
  anEntry,
} from '../testing/assignments.fixture';
import { allSaid, control, render, said } from '../testing/render';
import {
  LISE,
  NURUL,
  RAJESH,
  RATERS_MANAGER,
  REPORTS_TO_RATER,
  SESSION,
  TAN,
  aMember,
  firstAnswered,
  submitted,
} from '../review-session/testing/review-session.fixture';
import { LandingPage } from './landing.page';
import { ReviewSessionEntryComponent } from './review-session-entry.component';

/** A member as the landing page is sent it: the summary, without the answers and the counter. */
function summaryOf(
  member: ReturnType<typeof aMember>,
): ReviewSessionMemberSummary {
  return Object.fromEntries(
    Object.entries(member).filter(
      ([field]) => field !== 'answers' && field !== 'saveCounter',
    ),
  ) as unknown as ReviewSessionMemberSummary;
}

/** The four of the worked example: 6, 6, 4 and 5 of 12 required, which is 21 of 48; of 15 questions each, 21 of 60. */
function inProgress(): readonly ReviewSessionMemberSummary[] {
  return [
    aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
    aMember(RAJESH, 2, 'Rajesh Keswick', { answers: firstAnswered(6) }),
    aMember(NURUL, 3, 'Nurul Hartley', { answers: firstAnswered(4) }),
    aMember(LISE, 4, 'Lise Jo Hurst', {
      ...REPORTS_TO_RATER,
      answers: firstAnswered(5),
    }),
  ].map(summaryOf);
}

function entry(
  extra: Partial<ReviewSessionSummary> = {},
  inputs: { today?: DateOnly } = {},
) {
  const members = extra.members ?? inProgress();
  const reviewSession = aReviewSession({
    members,
    progress: {
      answered: members.reduce((sum, m) => sum + m.progress.answered, 0),
      required: members.reduce((sum, m) => sum + m.progress.required, 0),
      answeredCount: members.reduce((sum, m) => sum + m.progress.answeredCount, 0),
      questionCount: members.reduce((sum, m) => sum + m.progress.questionCount, 0),
    },
    ...extra,
  }).reviewSession;
  const fixture = render(ReviewSessionEntryComponent, {
    reviewSession,
    today: inputs.today ?? TODAY,
  });
  return fixture.nativeElement as HTMLElement;
}

afterEach(() => document.body.replaceChildren());

describe('ReviewSessionEntryComponent: a review session on My feedback', () => {
  it('says how many reviewees it is for and lists each by full name, with initials in their reviewee colour', () => {
    const host = entry();

    expect(said(host.querySelector('h2'))).toBe('Feedback for four reviewees');
    expect(said(host)).not.toContain('One form');
    expect(allSaid(host, '.people b')).toEqual([
      'Tansy Wynn Lowe',
      'Rajesh Keswick',
      'Nurul Hartley',
      'Lise Jo Hurst',
    ]);
    expect(allSaid(host, '.people app-avatar')).toEqual([
      'TW',
      'RK',
      'NH',
      'LJ',
    ]);
    expect(
      Array.from(host.querySelectorAll('.people li'), (li) =>
        li.getAttribute('data-who'),
      ),
    ).toEqual(['1', '2', '3', '4']);
  });

  it('gives each reviewee’s count and the count for the whole review session, as figures in text, and the due date', () => {
    const host = entry();

    expect(allSaid(host, '.people .n')).toEqual([
      '6 of 15',
      '6 of 15',
      '4 of 15',
      '5 of 15',
    ]);
    expect(said(host.querySelector('.prog'))).toBe('21 of 60 answered');
    expect(said(host.querySelector('.a .side'))).toBe('Due 4 Dec 2026');
    expect(said(host.querySelector('.a .muted'))).toBe('8 days left');
  });

  it('says for each reviewee the relationship alone; how answers are shown is said at the start of the form', () => {
    const host = entry({
      members: [
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(LISE, 2, 'Lise Jo Hurst', REPORTS_TO_RATER),
        aMember(RAJESH, 3, 'Dr Oda Bea Linden', RATERS_MANAGER),
      ].map(summaryOf),
    });

    expect(allSaid(host, '.people .how')).toEqual([
      'Your peer.',
      'Reports to you.',
      'Your manager.',
    ]);
    expect(said(host)).not.toContain('shown');
    expect(said(host)).not.toContain('combined');
  });

  it('not started: says so and offers to start, leading to the form', () => {
    const host = entry({
      state: 'NOT_STARTED',
      members: [
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ].map(summaryOf),
    });

    expect(said(host.querySelector('.m .state'))).toBe('Not started');
    const action = control(
      host,
      'Start feedback for Tansy Wynn Lowe and Rajesh Keswick',
    );
    expect(action.getAttribute('href')).toBe(
      `/survey/review-sessions/${SESSION}`,
    );
    expect(said(host.querySelector('h2'))).toBe('Feedback for two reviewees');
  });

  it('in progress: says so and offers to continue', () => {
    const host = entry({ state: 'IN_PROGRESS' });

    expect(said(host.querySelector('.m .state'))).toBe('In progress');
    const action = control(
      host,
      'Continue feedback for Tansy Wynn Lowe, Rajesh Keswick, Nurul Hartley and Lise Jo Hurst',
    );
    expect(action.classList).toContain('secondary');
    expect(said(action.querySelector('.words'))).toBe('Continue feedback');
  });

  it('partly submitted: "Submitted for 2 of 4", says who, and offers to continue', () => {
    const host = entry({
      state: 'PARTLY_SUBMITTED',
      members: [
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        submitted(RAJESH, 2, 'Rajesh Keswick'),
        aMember(NURUL, 3, 'Nurul Hartley', { answers: firstAnswered(4) }),
        aMember(LISE, 4, 'Lise Jo Hurst', REPORTS_TO_RATER),
      ].map(summaryOf),
    });

    expect(said(host.querySelector('.m .state'))).toBe('Submitted for 2 of 4');
    expect(allSaid(host, '.people .n')).toEqual([
      'Submitted',
      'Submitted',
      '4 of 15',
      '0 of 15',
    ]);
    expect(said(host.querySelector('.a .words'))).toBe('Continue feedback');
    expect(host.querySelector('.a a')?.classList).toContain('secondary');
  });

  it('submitted: gives the date and time of the last submission and offers to read what was sent', () => {
    const host = entry({
      state: 'SUBMITTED',
      lastSubmittedAt: AT_14_30,
      members: [
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        submitted(RAJESH, 2, 'Rajesh Keswick'),
      ].map(summaryOf),
    });

    expect(said(host.querySelector('.m .state'))).toBe('Submitted');
    expect(said(host.querySelector('.a .side'))).toBe('Submitted 2 Dec 2026');
    expect(said(host.querySelector('.a .muted'))).toBe('at 14:30');
    const action = host.querySelector('.a a');
    expect(said(action?.querySelector('.words'))).toBe('Read what you sent');
    expect(action?.classList).toContain('ghost');
    expect(host.classList).toContain('sent');
    expect(action?.getAttribute('href')).toBe(
      `/survey/review-sessions/${SESSION}`,
    );
  });

  it('overdue: says that it was due and can still be submitted, from the server’s word', () => {
    const host = entry(
      { isOverdue: true },
      { today: '2026-12-05' as DateOnly },
    );

    expect(said(host.querySelector('.m .overdue'))).toBe('Overdue');
    expect(said(host.querySelector('.a'))).toContain(
      'Was due 4 Dec 2026. You can still submit it.',
    );
  });

  it('shows no estimate of time and no count of comments: nothing supplies either', () => {
    const host = entry();

    expect(said(host)).not.toMatch(/minutes|comments/);
  });
});

describe('My feedback: a review session beside the individual assignments', () => {
  it('lists the review session as one item, and none of its members as an item of its own', () => {
    const answer = new Subject<Answer>();
    const fixture = render(LandingPage, {}, [
      { provide: AssignmentsApi, useValue: { landing: () => answer } },
    ]);
    const host = fixture.nativeElement as HTMLElement;

    answer.next(
      aLandingPage([
        aReviewSession({ members: inProgress() }),
        anEntry(AS_SELF),
        anEntry(),
      ]),
    );
    fixture.detectChanges();

    expect(host.querySelectorAll('app-review-session-entry')).toHaveLength(1);
    expect(host.querySelectorAll('app-assignment-row')).toHaveLength(2);
    expect(
      allSaid(host, 'app-review-session-entry h2, app-assignment-row h2'),
    ).toEqual([
      'Feedback for four reviewees',
      'Self-assessment',
      'Feedback for Ben Thorne',
    ]);
    expect(said(host.querySelector('.hero-sentence'))).toBe(
      'Three things need your feedback by 4 Dec 2026.',
    );
    // The hero's one go button leads to the first thing still to do: the review session.
    const go = host.querySelectorAll('.btn.go');
    expect(go).toHaveLength(1);
    expect(said(go[0])).toBe('Continue feedback');
    expect(go[0].getAttribute('href')).toBe(
      `/survey/review-sessions/${aReviewSession().reviewSession.id}`,
    );
    // The review session's card spans the width; its reviewees' chips say the relationship.
    expect(host.querySelector('app-review-session-entry')?.classList).toContain('wide');
  });

  it('two review sessions of one rater are two items, told apart by the names of their reviewees', () => {
    const answer = new Subject<Answer>();
    const fixture = render(LandingPage, {}, [
      { provide: AssignmentsApi, useValue: { landing: () => answer } },
    ]);
    const host = fixture.nativeElement as HTMLElement;
    const three = (names: readonly string[]) =>
      names.map((name, index) =>
        summaryOf(aMember([TAN, RAJESH, NURUL][index], index + 1, name)),
      );

    answer.next(
      aLandingPage([
        aReviewSession({
          members: three(['Tansy Wynn Lowe', 'Rajesh Keswick', 'Nurul Hartley']),
        }),
        aReviewSession({
          id: 'f0000000-0000-4000-8000-000000000002' as ReviewSessionSummary['id'],
          members: three(['Lise Jo Hurst', 'Sarah Penrose', 'Dr Oda Bea Linden']),
        }),
      ]),
    );
    fixture.detectChanges();

    expect(allSaid(host, 'app-review-session-entry .row-action')).toEqual([
      'Continue feedback for Tansy Wynn Lowe, Rajesh Keswick and Nurul Hartley',
      'Continue feedback for Lise Jo Hurst, Sarah Penrose and Dr Oda Bea Linden',
    ]);
  });
});
