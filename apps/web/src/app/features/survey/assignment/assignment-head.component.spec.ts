import type { AssignmentSummary } from '@orbit360/contract';
import {
  AS_DIRECT_REPORT,
  AS_PEER,
  AS_SELF,
  SUBMITTED,
  aSummary,
} from '../testing/assignments.fixture';
import { allSaid, render, said } from '../testing/render';
import { AssignmentHeadComponent } from './assignment-head.component';

function draw(extra: Partial<AssignmentSummary> = {}) {
  const fixture = render(AssignmentHeadComponent, {
    assignment: aSummary(extra),
  });
  const root = fixture.nativeElement as HTMLElement;
  return { root, lines: () => allSaid(root, 'p') };
}

describe('AssignmentHeadComponent: the head of a form', () => {
  it('says the relationship, the cycle, the survey’s title and the due date; who it is for is the session bar’s title', () => {
    const { root, lines } = draw();

    expect(root.querySelector('h1')).toBeNull();
    expect(lines()).toEqual([
      'Year-end 360 review 2026, Team 360',
      'Due 4 Dec 2026',
      'Reports to you. Your answers are shown with your name.',
    ]);
  });

  it('a manager’s feedback is said to carry the manager’s name, and nothing calls it combined', () => {
    const { root } = draw();

    expect(said(root)).toContain('shown with your name');
    expect(said(root)).not.toContain('combined');
  });

  it('a peer is told that the answers are combined, and shown only when at least the cycle’s minimum respond', () => {
    const { lines } = draw(AS_PEER);

    expect(lines()[2]).toBe(
      'Your peer. Your answers are combined with other peers’, and shown only when three or more of you respond.',
    );
  });

  it('where the cycle’s minimum is five, the statement says five', () => {
    const { lines } = draw({
      ...AS_PEER,
      anonymity: { isAnonymous: true, minimum: 5 },
    });

    expect(lines()[2]).toContain('only when five or more of you respond');
  });

  it('a direct report is told that the answers are combined with other direct reports’', () => {
    const { lines } = draw(AS_DIRECT_REPORT);

    expect(lines()[2]).toBe(
      'Your manager. Your answers are combined with other direct reports’, and shown only when three or more of you respond.',
    );
  });

  it('a self-assessment says that it is one, names no other ratee, and says the answers are shown as the rater’s own', () => {
    const { root, lines } = draw(AS_SELF);

    expect(said(root)).not.toContain('Aisha Redfern');
    expect(lines()[2]).toBe('Your answers are shown as your own.');
  });

  it('past the due date, when the server says so, the head says it was due and can still be submitted', () => {
    const { lines } = draw({ isOverdue: true });

    expect(lines().slice(0, 2)).toEqual([
      'Year-end 360 review 2026, Team 360',
      'Was due 4 Dec 2026. You can still submit it.',
    ]);
  });

  it('a submitted assignment says when it was submitted, in product time, and that it is final', () => {
    const { lines } = draw(SUBMITTED);

    expect(lines().slice(0, 2)).toEqual([
      'Year-end 360 review 2026, Team 360',
      'Submitted 2 Dec 2026, 14:30. It cannot be changed.',
    ]);
  });
});
