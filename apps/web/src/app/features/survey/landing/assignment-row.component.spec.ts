import type { AssignmentSummary, DateOnly } from '@orbit360/contract';
import {
  AS_DIRECT_REPORT,
  AS_PEER,
  AS_SELF,
  BEN,
  SUBMITTED,
  TODAY,
  aSummary,
} from '../testing/assignments.fixture';
import { allSaid, found, render, said } from '../testing/render';
import { AssignmentRowComponent } from './assignment-row.component';

function draw(
  extra: Partial<AssignmentSummary> = {},
  inputs: Readonly<Record<string, unknown>> = {},
) {
  const fixture = render(AssignmentRowComponent, {
    assignment: aSummary(extra),
    today: TODAY,
    ...inputs,
  });
  const root = fixture.nativeElement as HTMLElement;
  return { root, action: () => found<HTMLAnchorElement>(root, '.a a') };
}

/** Four of twelve required answers, and four of twenty questions in all. */
const FOUR_OF_TWELVE = {
  answered: 4,
  required: 12,
  answeredCount: 4,
  questionCount: 20,
  sections: [],
};

describe('AssignmentRowComponent: one assignment on My feedback', () => {
  it('says who the feedback is for, the relationship, the cycle, the survey’s title, the due date, the status, the progress and the action', () => {
    const { root, action } = draw();

    expect(said(found(root, '.m app-status'))).toBe('Not started');
    expect(said(found(root, '.c h2'))).toBe('Feedback for Ben Thorne');
    expect(allSaid(root, '.c p')).toEqual([
      'Reports to you.',
      'Year-end 360 review 2026, Team 360',
      '0 of 7 answered',
    ]);
    expect(allSaid(root, '.a p')).toEqual(['Due 4 Dec 2026', '8 days left']);
    expect(said(action())).toBe('Start feedback for Ben Thorne');
    expect(action().getAttribute('href')).toBe(`/survey/assignments/${BEN}`);
  });

  it('names the cycle alone, with no comma left hanging, where the questionnaire has no title to give yet', () => {
    const { root } = draw({ surveyTitle: '' });

    expect(said(found(root, '.where')).endsWith(',')).toBe(false);
    expect(said(found(root, '.where'))).not.toContain(',');
  });

  it('shows the title of the survey version the server sent', () => {
    const { root } = draw({ surveyTitle: 'Team 360' });

    expect(said(root)).toContain('Team 360');
  });

  it('not started reads "Not started" and offers to start', () => {
    const { root, action } = draw({
      progress: { ...FOUR_OF_TWELVE, answered: 0, answeredCount: 0 },
    });

    expect(said(found(root, 'app-status'))).toBe('Not started');
    expect(said(found(action(), '.words'))).toBe('Start feedback');
    expect(said(root)).toContain('0 of 20 answered');
  });

  it('in progress reads "In progress", says four of twelve and offers to continue', () => {
    const { root, action } = draw({
      status: 'IN_PROGRESS',
      progress: FOUR_OF_TWELVE,
    });

    expect(said(found(root, 'app-status'))).toBe('In progress');
    expect(said(root)).toContain('4 of 20 answered');
    expect(said(found(action(), '.words'))).toBe('Continue feedback');
    // The bar is a picture of the figure beside it, and is hidden from assistive technology.
    expect(found(root, 'app-meter').getAttribute('aria-hidden')).toBe('true');
  });

  it('submitted reads "Submitted", says when in product time, and offers to read what was sent', () => {
    const { root, action } = draw({
      ...SUBMITTED,
      progress: { ...FOUR_OF_TWELVE, answered: 12, answeredCount: 12 },
    });

    expect(said(found(root, 'app-status'))).toBe('Submitted');
    expect(said(root)).toContain('12 of 20 answered');
    // A submitted form's bar is full, as a submitted member's is in a review session, though optional questions were left.
    expect(found(root, 'app-meter').style.getPropertyValue('--v').trim()).toBe(
      '100',
    );
    expect(allSaid(root, '.a p')).toEqual(['Submitted 2 Dec 2026', 'at 14:30']);
    expect(said(found(action(), '.words'))).toBe('Read what you sent');
    expect(action().classList.contains('ghost')).toBe(true);
    expect(action().getAttribute('href')).toBe(`/survey/assignments/${BEN}`);
    // A row of the Submitted card, not a task card.
    expect(root.classList.contains('sent')).toBe(true);
    expect(root.classList.contains('card')).toBe(false);
  });

  it('still to do, it is a task card with a secondary action, the person and the relationship as a group chip', () => {
    const { root, action } = draw(AS_PEER);

    expect(root.classList).toContain('task');
    expect(action().className).toContain('secondary');
    expect(said(found(root, '.m app-group-chip'))).toBe('Your peer');
    expect(found(root, '.m app-avatar')).toBeTruthy();
  });

  it('the self-assessment carries the self tile and chip, not an avatar', () => {
    const { root } = draw(AS_SELF);

    expect(root.querySelector('.m app-avatar')).toBeNull();
    expect(found(root, '.m .tile')).toBeTruthy();
    expect(said(found(root, '.m app-group-chip'))).toBe('Self-assessment');
  });

  it('beside a peer’s entry: the relationship alone; how answers are shown is said at the start of the form and before submitting', () => {
    const { root } = draw(AS_PEER);

    expect(allSaid(root, '.c p')[0]).toBe('Your peer.');
    expect(said(root)).not.toContain('shown');
    expect(said(root)).not.toContain('combined');
  });

  it('beside a manager’s entry: the relationship alone, with no sentence on how answers are shown', () => {
    const { root } = draw();

    expect(allSaid(root, '.c p')[0]).toBe('Reports to you.');
    expect(said(root)).not.toContain('shown');
    expect(said(root)).not.toContain('combined');
  });

  it('a direct report is told that the feedback is for their manager, and nothing more on how it is shown', () => {
    const { root } = draw(AS_DIRECT_REPORT);

    expect(allSaid(root, '.c p')[0]).toBe('Your manager.');
    expect(said(root)).not.toContain('combined');
  });

  it('the self-assessment is named as one, carries no line on how it is shown, and its action says so', () => {
    const { root, action } = draw(AS_SELF);

    expect(said(found(root, '.c h2'))).toBe('Self-assessment');
    expect(root.querySelector('.c .how')).toBeNull();
    expect(said(root)).not.toContain('shown');
    expect(said(action())).toBe('Start self-assessment');
  });

  it('an overdue entry, when the server says so, says that it was due and can still be submitted', () => {
    const { root, action } = draw(
      { isOverdue: true },
      { today: '2026-12-07' as DateOnly },
    );

    expect(said(found(root, '.m .overdue'))).toBe('Overdue');
    expect(allSaid(root, '.a p')).toEqual([
      'Was due 4 Dec 2026. You can still submit it.',
    ]);
    expect(said(found(action(), '.words'))).toBe('Start feedback');
  });

  it('on the due date itself nothing is marked as overdue', () => {
    const { root } = draw({}, { today: '2026-12-04' as DateOnly });

    expect(said(root)).not.toContain('Overdue');
    expect(allSaid(root, '.a p')).toEqual(['Due 4 Dec 2026', 'Due today']);
  });

  it('the device’s date decides nothing: past the due date without the server’s word, no overdue words are shown', () => {
    const { root } = draw({}, { today: '2026-12-09' as DateOnly });

    expect(said(root)).not.toContain('Overdue');
    expect(said(root)).not.toContain('Was due');
    expect(allSaid(root, '.a p')).toEqual(['Due 4 Dec 2026']);
  });

  it('where the survey version requires no answer, the entry still counts its optional questions', () => {
    const { root } = draw({
      status: 'IN_PROGRESS',
      progress: {
        answered: 0,
        required: 0,
        answeredCount: 3,
        questionCount: 107,
        sections: [],
      },
    });

    expect(said(root)).toContain('3 of 107 answered');
    expect(root.querySelector('app-meter')).not.toBeNull();
  });

  it('where the survey version has no question, the entry shows no fraction', () => {
    const { root } = draw({
      progress: {
        answered: 0,
        required: 0,
        answeredCount: 0,
        questionCount: 0,
        sections: [],
      },
    });

    expect(said(root)).toContain('No answer is required.');
    expect(root.querySelector('app-meter')).toBeNull();
    expect(said(root)).not.toContain('0 of 0');
  });
});
