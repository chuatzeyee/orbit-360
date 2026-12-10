import { Router } from '@angular/router';
import type {
  AssignmentDetail,
  AssignmentId,
  LandingPage,
} from '@orbit360/contract';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { NoAnswer } from '../../../core/api/api-failure';
import { AssignmentsApi } from '../data/assignments.api';
import {
  AS_PEER,
  AS_SELF,
  BEN,
  SUBMITTED,
  aDetail,
  aLandingPage,
  aReviewSession,
  anEntry,
  assignmentId,
  refused,
} from '../testing/assignments.fixture';
import {
  allSaid,
  control,
  found,
  render,
  said,
  settle,
} from '../testing/render';
import { ConfirmationPage } from './confirmation.page';

function setUp(id: string = BEN) {
  const opens: Subject<AssignmentDetail>[] = [];
  const lists: Subject<LandingPage>[] = [];
  const api = {
    open: vi.fn<(id: AssignmentId) => Subject<AssignmentDetail>>(() => {
      const answer = new Subject<AssignmentDetail>();
      opens.push(answer);
      return answer;
    }),
    landing: vi.fn(() => {
      const answer = new Subject<LandingPage>();
      lists.push(answer);
      return answer;
    }),
  };
  const fixture = render(ConfirmationPage, { assignmentId: id }, [
    { provide: AssignmentsApi, useValue: api },
  ]);
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true);
  const root = fixture.nativeElement as HTMLElement;
  /** The server answers both reads: the assignment, and what is asked of the person. */
  const answerWith = async (
    detail: AssignmentDetail,
    page: LandingPage = aLandingPage([anEntry(SUBMITTED)]),
  ) => {
    opens[opens.length - 1].next(detail);
    lists[lists.length - 1].next(page);
    await settle(fixture);
  };
  return { fixture, root, api, opens, lists, navigate, answerWith };
}

const BEN_SUBMITTED = aDetail(SUBMITTED);

describe('ConfirmationPage: after submitting', () => {
  it('while loading, says nothing of a submission', () => {
    const { root } = setUp();

    expect(found(root, '[aria-busy="true"]')).toBeTruthy();
    expect(said(root)).not.toContain('submitted');
  });

  it('says whose feedback was submitted, when in product time, and that it is final', async () => {
    const { root, api, answerWith } = setUp();
    await answerWith(BEN_SUBMITTED);

    expect(api.open).toHaveBeenCalledWith(BEN);
    expect(said(found(root, 'app-status'))).toBe('Submitted');
    expect(said(found(root, 'h1'))).toBe(
      'Your feedback for Ben Thorne has been submitted.',
    );
    expect(said(found(root, '.lede'))).toBe(
      'Submitted 2 Dec 2026, 14:30. It cannot be changed.',
    );
  });

  it('for a self-assessment, says that the self-assessment has been submitted, and names no other ratee', async () => {
    const { root, answerWith } = setUp();
    await answerWith(aDetail({ ...AS_SELF, ...SUBMITTED }));

    expect(said(found(root, 'h1'))).toBe(
      'Your self-assessment has been submitted.',
    );
    expect(said(root)).not.toContain('Aisha Redfern');
  });

  it('shows the title of the survey version, with the cycle', async () => {
    const { root, answerWith } = setUp();
    await answerWith(BEN_SUBMITTED);

    const rows = allSaid(found(root, '.what'), 'dd');
    expect(rows).toContain('Year-end 360 review 2026');
    expect(rows.some((row) => row.startsWith('Team 360'))).toBe(true);
  });

  it('does not repeat how the submitted feedback will be shown: that was said before submitting', async () => {
    const { root, answerWith } = setUp();
    await answerWith(aDetail({ ...AS_PEER, ...SUBMITTED }));

    const what = said(found(root, '.what'));
    expect(what).toContain('Your peer');
    expect(what).not.toContain('How it is shown');
    expect(what).not.toContain('combined');
    expect(what).not.toContain('shown only when');
  });

  it('says what is still asked, with a way to it', async () => {
    const { root, answerWith } = setUp();
    await answerWith(
      BEN_SUBMITTED,
      aLandingPage([
        anEntry({ ...AS_SELF, id: assignmentId(2) }),
        anEntry({ id: assignmentId(3) }),
        anEntry(SUBMITTED),
      ]),
    );

    const aside = found(root, 'aside');
    expect(said(found(aside, 'h2'))).toBe('Two things left');
    expect(said(found(aside, 'p'))).toBe(
      'Your self-assessment is due 4 Dec 2026.',
    );
    const next = control(aside, 'Start self-assessment');
    expect(next.getAttribute('href')).toBe(
      `/survey/assignments/${assignmentId(2)}`,
    );
    expect(control(aside, 'Back to My feedback').getAttribute('href')).toBe(
      '/survey',
    );
  });

  it('with nothing still to do, says that everything asked has been submitted', async () => {
    const { root, answerWith } = setUp();
    await answerWith(BEN_SUBMITTED);

    const aside = found(root, 'aside');
    expect(said(found(aside, 'h2'))).toBe(
      'You have submitted everything asked of you.',
    );
    expect(allSaid(aside, 'a')).toEqual(['Back to My feedback']);
  });

  it('a review session still to do is one of the things left, and its due date is read from it', async () => {
    const { root, answerWith } = setUp();
    await answerWith(
      BEN_SUBMITTED,
      aLandingPage([
        aReviewSession({
          members: [
            { ...memberOf(4), position: 1 },
            { ...memberOf(5), position: 2 },
          ],
        }),
        anEntry({ id: assignmentId(3) }),
      ]),
    );

    const aside = found(root, 'aside');
    expect(said(found(aside, 'h2'))).toBe('Two things left');
    expect(said(found(aside, 'p'))).toBe(
      'Your feedback for two reviewees is due 4 Dec 2026.',
    );
    // The way on is the form for the review session, under its own words.
    const action = found(aside, 'a.btn');
    expect(said(action)).toBe('Continue feedback');
    expect(action.getAttribute('href')).toBe(
      '/survey/review-sessions/f0000000-0000-4000-8000-000000000001',
    );
  });

  it('the confirmation is never withheld because the list of what is left cannot be read: the aside then offers only the way back', async () => {
    const { fixture, root, opens, lists } = setUp();
    opens[0].next(BEN_SUBMITTED);
    lists[0].error(new NoAnswer());
    await settle(fixture);

    expect(said(found(root, 'h1'))).toBe(
      'Your feedback for Ben Thorne has been submitted.',
    );
    expect(allSaid(found(root, 'aside'), 'h2, p')).toEqual([]);
    expect(allSaid(found(root, 'aside'), 'a')).toEqual(['Back to My feedback']);
  });

  it('everything shown is the server’s record of the assignment the address names', async () => {
    const { root, api, answerWith } = setUp(assignmentId(7));
    await answerWith(
      aDetail({
        ...SUBMITTED,
        id: assignmentId(7),
        ratee: { displayName: 'Chet Wilder', jobTitle: null, division: null },
      }),
    );

    expect(api.open).toHaveBeenCalledWith(assignmentId(7));
    expect(said(found(root, 'h1'))).toBe(
      'Your feedback for Chet Wilder has been submitted.',
    );
  });

  it('for an assignment that is not submitted, the address is replaced with the form’s, and nothing says that it was submitted', async () => {
    const { root, navigate, answerWith } = setUp();
    await answerWith(aDetail({ status: 'IN_PROGRESS' }));

    expect(navigate).toHaveBeenCalledWith(['/survey', 'assignments', BEN], {
      replaceUrl: true,
    });
    expect(said(root)).not.toContain('submitted');
  });

  it('an assignment that is not the person’s shows "no such form", with a link to My surveys', async () => {
    const { fixture, root, opens } = setUp();
    opens[0].error(refused('NOT_FOUND'));
    await settle(fixture);

    expect(said(found(root, 'h1'))).toBe(
      'Form not found',
    );
    expect(control(root, 'Back to My feedback')).toBeTruthy();
    expect(said(root)).not.toContain('has been submitted');
  });

  it('a failed load says so and offers "Try again", which loads the confirmation', async () => {
    const { fixture, root, opens, answerWith } = setUp();
    opens[0].error(new NoAnswer());
    await settle(fixture);

    expect(said(found(root, '[role="alert"] .alert-title'))).toBe(
      'The confirmation could not be loaded.',
    );
    expect(said(root)).not.toContain('has been submitted');

    control(root, 'Try again').click();
    await answerWith(BEN_SUBMITTED);

    expect(said(found(root, 'h1'))).toBe(
      'Your feedback for Ben Thorne has been submitted.',
    );
  });
});

function memberOf(n: number) {
  const { ratee, raterGroupType, anonymity, status, submittedAt, progress } =
    anEntry(AS_PEER).assignment;
  return {
    assignmentId: assignmentId(n),
    ratee,
    raterGroupType,
    anonymity,
    status,
    submittedAt,
    progress,
  };
}
