import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AssignmentSummary, DateOnly } from '@orbit360/contract';
import {
  AvatarComponent,
  GroupChipComponent,
  IconComponent,
  MeterComponent,
  StatusComponent,
  daysBetween,
  formatDate,
  formatDateOnly,
  formatTime,
} from '../../../shared/ui';
import { formAddress } from '../addresses';
import {
  ASSIGNMENT_STATUS_WORD,
  outOf,
  relationship,
} from '../stand-ins/words';
import {
  FORM,
  READ_WHAT_YOU_SENT,
  daysLeft,
  dueLine,
  entryAction,
  entryTitle,
  groupOf,
  relationshipChip,
  questionsAnswered,
} from '../words';
import { answeredShare } from '../form/progress';
import { STATUS_KIND } from './status-kind';

/**
 * One assignment on My feedback. Still to do, it is a task card: the person (or the self-assessment tile), the
 * relationship as a group chip and the status in `.m`; in `.c` whom the feedback is
 * for, the relationship with how this feedback will be shown, the cycle, the survey's
 * title and the progress the server counted; in `.a` the due date and the one action
 * that fits the status. Submitted, it is a row of the Submitted card, with when it was
 * sent and the way to read it. Whether it is overdue is the server's word, and the days
 * left are counted from the server's own today.
 */
@Component({
  selector: 'app-assignment-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    GroupChipComponent,
    IconComponent,
    MeterComponent,
    RouterLink,
    StatusComponent,
  ],
  host: {
    class: 'entry',
    '[class.card]': '!sent()',
    '[class.task]': '!sent()',
    '[class.sent]': 'sent()',
  },
  styleUrl: './entry.scss',
  template: `
    @let entry = assignment();
    <div class="m">
      @if (self()) {
        <span class="tile t-lavender" aria-hidden="true">
          <app-icon name="group-self" />
        </span>
      } @else {
        <app-avatar [name]="entry.ratee.displayName" />
      }
      @if (!sent()) {
        <app-group-chip [group]="group()" [text]="chip()" />
      }
      <app-status [kind]="status().kind">{{ status().word }}</app-status>
      @if (entry.isOverdue) {
        <span class="pill t-rose overdue"
          ><app-icon name="warning" [size]="14" />Overdue</span
        >
      }
    </div>
    <div class="c">
      <h2 class="statement">{{ title() }}</h2>
      @if (how()) {
        <p class="how">{{ how() }}</p>
      }
      <p class="where">
        <app-icon name="survey" [size]="14" />{{
          entry.surveyTitle.trim()
            ? entry.cycle.name + ', ' + entry.surveyTitle
            : entry.cycle.name
        }}
      </p>
      @if (entry.progress.questionCount > 0) {
        <app-meter class="row-meter" [value]="share()" />
        <p class="row-progress">
          <b>{{ progress() }}</b>
        </p>
      } @else {
        <p class="row-progress">{{ noAnswerRequired }}</p>
      }
    </div>
    <div class="a">
      <div class="when">
        @if (entry.submittedAt; as at) {
          <p class="side">
            <app-icon name="submit" [size]="14" />Submitted {{ date(at) }}
          </p>
          <p class="muted">at {{ time(at) }}</p>
        } @else if (entry.isOverdue) {
          <p class="muted"><app-icon name="due" [size]="14" />{{ due() }}</p>
        } @else {
          <p class="side">
            <app-icon name="due" [size]="14" />Due {{ dueDate() }}
          </p>
          @if (left()) {
            <p class="muted">{{ left() }}</p>
          }
        }
      </div>
      <a
        class="row-action"
        [class]="sent() ? 'btn ghost sm' : 'btn secondary'"
        [routerLink]="address()"
      >
        <app-icon
          [name]="
            sent()
              ? 'preview'
              : entry.status === 'IN_PROGRESS'
                ? 'activate'
                : 'start'
          "
          [size]="sent() ? 16 : 18"
        />
        <span class="words">{{ action() }}</span>
        @if (!self()) {
          <span class="vh"> for {{ entry.ratee.displayName }}</span>
        }
      </a>
    </div>
  `,
})
export class AssignmentRowComponent {
  readonly assignment = input.required<AssignmentSummary>();
  /** The calendar date in product time when the server built the list. */
  readonly today = input.required<DateOnly>();

  protected readonly noAnswerRequired = FORM.noAnswerRequired;
  protected readonly date = formatDate;
  protected readonly time = formatTime;

  protected readonly self = computed(
    () => this.assignment().raterGroupType === 'SELF',
  );
  protected readonly sent = computed(
    () => this.assignment().status === 'SUBMITTED',
  );
  protected readonly status = computed(() => {
    const { status } = this.assignment();
    return { ...ASSIGNMENT_STATUS_WORD[status], kind: STATUS_KIND[status] };
  });
  protected readonly group = computed(() =>
    groupOf(this.assignment().raterGroupType),
  );
  protected readonly chip = computed(() =>
    relationshipChip(this.assignment().raterGroupType),
  );
  protected readonly title = computed(() =>
    entryTitle(this.assignment().ratee.displayName, this.self()),
  );
  protected readonly how = computed(() => {
    // How answers are shown is said once, at the start of the form and before submitting
    return relationship(this.assignment().raterGroupType);
  });
  /** Every question answered, required or optional, as a share; full once submitted, as in a review session. */
  protected readonly share = computed(() =>
    this.sent() ? 100 : answeredShare(this.assignment().progress),
  );
  protected readonly progress = computed(() => {
    const { answeredCount, questionCount } = this.assignment().progress;
    return questionsAnswered(outOf(answeredCount, questionCount));
  });
  protected readonly dueDate = computed(() =>
    formatDateOnly(this.assignment().cycle.dueDate),
  );
  protected readonly due = computed(() => dueLine(this.dueDate(), true));
  protected readonly left = computed(() =>
    daysLeft(daysBetween(this.today(), this.assignment().cycle.dueDate)),
  );
  protected readonly action = computed(() => {
    const { status } = this.assignment();
    return status === 'SUBMITTED'
      ? READ_WHAT_YOU_SENT
      : entryAction(status === 'IN_PROGRESS', this.self());
  });
  protected readonly address = computed(() =>
    formAddress(this.assignment().id),
  );
}
