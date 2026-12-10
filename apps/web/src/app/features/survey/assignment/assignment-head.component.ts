import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { AssignmentSummary } from '@orbit360/contract';
import { IconComponent, formatDateOnly, formatDateTime } from '../../../shared/ui';
import { howShown, relationship } from '../stand-ins/words';
import { dueLine, submittedAndFinal } from '../words';

/**
 * The head of a form: the cycle, the survey's title and the
 * due date; the relationship, and how this feedback will be shown. Who the feedback is
 * for, or that it is the rater's self-assessment, is the session bar's title. It
 * stands before the first question. Everything in it is the server's: the title is the survey version's, the
 * date is the cycle's as it now stands, and "overdue" is said only when the server
 * says so.
 */
@Component({
  selector: 'app-assignment-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <p class="muted">
      <app-icon name="survey" [size]="16" />
      <span>{{ assignment().cycle.name }}, {{ assignment().surveyTitle }}</span>
    </p>
    <p class="muted">
      <app-icon [name]="assignment().submittedAt ? 'submit' : 'due'" [size]="16" />
      <span>{{ when() }}</span>
    </p>
    <p class="muted">
      <app-icon [name]="assignment().anonymity.isAnonymous ? 'anonymity' : 'person'" [size]="16" />
      <span>{{ how() }}</span>
    </p>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-2);
    }

    p {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      font: var(--type-small);
    }

    app-icon {
      flex: none;
      margin-top: 2px;
      color: var(--ink-3);
    }
  `,
})
export class AssignmentHeadComponent {
  readonly assignment = input.required<AssignmentSummary>();

  protected readonly when = computed(() => {
    const { cycle, submittedAt, isOverdue } = this.assignment();
    return submittedAt
      ? submittedAndFinal(formatDateTime(submittedAt))
      : dueLine(formatDateOnly(cycle.dueDate), isOverdue);
  });

  protected readonly how = computed(() => {
    const { raterGroupType, anonymity } = this.assignment();
    return [relationship(raterGroupType), howShown(raterGroupType, anonymity)]
      .filter(Boolean)
      .join(' ');
  });
}
