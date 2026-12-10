import { NoAnswer } from '../../../../core/api/api-failure';
import { explain } from '../cycle-messages';
import {
  aCompletion,
  aCycle,
  aReadiness,
  allSaid,
  anActiveCycle,
  control,
  dialogsOpenAndClose,
  render,
  said,
} from '../cycle.testing';
import { ActivateDialogComponent } from './activate-dialog.component';
import { CloseDialogComponent } from './close-dialog.component';

describe('ActivateDialogComponent', () => {
  beforeEach(dialogsOpenAndClose);

  function draw(inputs: Record<string, unknown> = {}) {
    const fixture = render(ActivateDialogComponent, {
      open: true,
      cycle: aCycle(),
      readiness: aReadiness({ raterCount: 412, rateeCount: 124, assignmentCount: 956 }),
      ...inputs,
    });
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('says how many reviewers and reviewees are involved, and what can no longer change', () => {
    const { root } = draw();

    expect(said(root.querySelector('h2'))).toBe('Activate 2026 year-end review?');
    expect(allSaid(root, 'app-dialog p')).toEqual([
      '412 reviewers will give feedback on 124 reviewees, in 956 assignments.',
      'The survey version, rater groups, minimum, reviewees and assignments are then fixed.',
    ]);
  });

  it('is named by its title; its buttons are the action, as the send button, and the way back by name', () => {
    const { fixture, root } = draw();
    const confirmed = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);

    const dialog = root.querySelector('dialog');
    expect(said(root.querySelector(`#${dialog?.getAttribute('aria-labelledby')}`))).toBe(
      'Activate 2026 year-end review?',
    );
    expect(root.querySelector('.btn.send')).toBe(control(root, 'Activate cycle'));
    control(root, 'Activate cycle').click();
    expect(confirmed).toHaveBeenCalledTimes(1);

    control(root, 'Keep it a draft').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('before the start date, states the planned date and that the cycle opens today', () => {
    const { root } = draw({
      readiness: aReadiness({
        warnings: {
          rateesWithoutAssignments: [],
          isBeforeStartDate: true,
          isSurveyArchived: false,
          isSurveyVersionWithdrawn: false,
        },
      }),
    });

    expect(allSaid(root, 'app-dialog p')[1]).toBe(
      'The planned start date is 1 Dec 2026. Activating opens the cycle to reviewers today.',
    );
  });

  it('says how many groups that can never be shown were confirmed', () => {
    const { root } = draw({ confirmedCount: 1 });

    expect(allSaid(root, 'app-dialog p')).toContain(
      'You confirmed 1 group below the minimum.',
    );
  });

  it('shows a refusal inside the dialog while the request is busy no longer', () => {
    const { root } = draw({ notice: explain(new NoAnswer(), 'The cycle could not be activated.') });

    expect(said(root.querySelector('[role="alert"] .alert-title'))).toBe(
      'The cycle could not be activated.',
    );
  });
});

describe('CloseDialogComponent', () => {
  beforeEach(dialogsOpenAndClose);

  function draw(completion = aCompletion()) {
    const fixture = render(CloseDialogComponent, {
      open: true,
      cycle: anActiveCycle(),
      completion,
    });
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('says how many assignments are unfinished, how many reviewees would have a group left out, and that closing cannot be undone', () => {
    const figures = {
      totalCount: 40,
      submittedCount: 23,
      inProgressCount: 6,
      notStartedCount: 11,
      outstandingCount: 17,
      percentComplete: 58,
    };
    const { root } = draw(aCompletion({ overall: figures, rateesBelowMinimumCount: 2 }));

    expect(said(root.querySelector('h2'))).toBe('Close 2026 year-end review?');
    expect(allSaid(root, 'app-dialog p')).toEqual([
      '17 assignments are unfinished and will not count.',
      '2 reviewees would have a group not shown in their report.',
      'No more feedback can be given. Closing cannot be undone.',
    ]);
    expect(said(root.querySelector('.modal-actions'))).toBe('Close cycle Keep it active');
  });

  it('with nothing submitted, says that no report will have any content', () => {
    const nothing = {
      totalCount: 40,
      submittedCount: 0,
      inProgressCount: 6,
      notStartedCount: 34,
      outstandingCount: 40,
      percentComplete: 0,
    };
    const { root } = draw(aCompletion({ overall: nothing, rateesBelowMinimumCount: 0 }));

    expect(allSaid(root, 'app-dialog p')).toEqual([
      'No feedback is submitted, so every report will be empty.',
      '40 assignments are unfinished and will not count.',
      'No more feedback can be given. Closing cannot be undone.',
    ]);
  });

  it('"Keep it active" closes the dialog and confirms nothing', () => {
    const { fixture, root } = draw();
    const confirmed = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);

    control(root, 'Keep it active').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.open()).toBe(false);
    expect(confirmed).not.toHaveBeenCalled();
  });
});
