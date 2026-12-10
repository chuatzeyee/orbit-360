import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  DateOnly,
  ReviewSessionMemberSummary,
  ReviewSessionSummary,
} from '@orbit360/contract';
import {
  AvatarComponent,
  GroupChipComponent,
  IconComponent,
  StatusComponent,
  type StatusKind,
  type Who,
  daysBetween,
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatTime,
} from '../../../shared/ui';
import { reviewSessionAddress } from '../review-session/review-session.api';
import { namesInWords } from '../review-session/review-session.state';
import {
  REVIEW_SESSION,
  feedbackFor,
  sessionAction,
  submittedForSome,
} from '../review-session/words';
import {
  ASSIGNMENT_STATUS_WORD,
  type StatusWord,
  outOf,
  relationship,
} from '../stand-ins/words';
import {
  daysLeft,
  dueLine,
  groupOf,
  relationshipChip,
  questionsAnswered,
} from '../words';
import { answeredShare } from '../form/progress';

/**
 * One review session on My feedback. Still to do, it is the wide task card: the reviewees' avatars
 * in their reviewee colours, the "Review session" pill, the relationships as group
 * chips and the state in `.m`; in `.c` how many reviewees it is for, each of them by
 * full name with how their feedback is shown and their count on a bar of their colour,
 * and the count for the whole; in `.a` the due date and the one action that fits the
 * state. Submitted, it is a row of the Submitted card. It shows what the contract
 * sends and nothing else: no estimate of time, which nothing supplies.
 */
@Component({
  selector: 'app-review-session-entry',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, GroupChipComponent, IconComponent, RouterLink, StatusComponent],
  host: {
    class: 'entry',
    '[class.card]': '!sent()',
    '[class.task]': '!sent()',
    '[class.session]': '!sent()',
    '[class.sent]': 'sent()',
  },
  styleUrls: ['./entry.scss', './review-session-entry.component.scss'],
  template: `
    @let session = reviewSession();
    <div class="m">
      <span class="stack" aria-hidden="true">
        @for (member of session.members; track member.assignmentId) {
          <app-avatar
            [name]="member.ratee.displayName"
            [who]="whoOf(member)"
            [size]="sent() ? 'sm' : 'md'"
          />
        }
      </span>
      @if (!sent()) {
        <span class="pill t-iris"><app-icon name="sections" [size]="14" />Review session</span>
        @for (group of groups(); track group.group) {
          <app-group-chip [group]="group.group" [text]="group.text" />
        }
      }
      <app-status [kind]="status().kind">{{ status().word }}</app-status>
      @if (session.isOverdue) {
        <span class="pill t-rose overdue"><app-icon name="warning" [size]="14" />Overdue</span>
      }
    </div>
    <div class="c">
      <h2 class="statement">{{ title() }}</h2>
      <ul class="people" aria-label="Reviewees">
        @for (member of session.members; track member.assignmentId) {
          <li [attr.data-who]="member.position" [style.--share]="shareOf(member)">
            <app-avatar
              size="sm"
              [name]="member.ratee.displayName"
              [who]="whoOf(member)"
            />
            <span class="who">
              <b>{{ member.ratee.displayName }}</b>
              <span class="how">{{ how(member) }}</span>
            </span>
            <span class="n">{{ count(member) }}</span>
            <span class="bar" aria-hidden="true"><i></i></span>
          </li>
        }
      </ul>
      <p class="prog">
        <b>{{ total() }}</b>
      </p>
      @if (saved(); as at) {
        <p class="where"><app-icon name="saved" [size]="14" />Last saved {{ at }}</p>
      }
    </div>
    <div class="a">
      <div class="when">
        @if (session.state === 'SUBMITTED' && session.lastSubmittedAt; as at) {
          <p class="side"><app-icon name="submit" [size]="14" />Submitted {{ date(at) }}</p>
          <p class="muted">at {{ time(at) }}</p>
        } @else if (session.isOverdue) {
          <p class="muted"><app-icon name="due" [size]="14" />{{ due() }}</p>
        } @else {
          <p class="side"><app-icon name="due" [size]="14" />Due {{ dueDate() }}</p>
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
          [name]="sent() ? 'preview' : session.state === 'NOT_STARTED' ? 'start' : 'activate'"
          [size]="sent() ? 16 : 18"
        />
        <span class="words">{{ action() }}</span>
        <span class="vh"> for {{ names() }}</span>
      </a>
    </div>
  `,
})
export class ReviewSessionEntryComponent {
  readonly reviewSession = input.required<ReviewSessionSummary>();
  /** The calendar date in product time when the server built the list. */
  readonly today = input.required<DateOnly>();

  protected readonly date = formatDate;
  protected readonly time = formatTime;

  protected readonly sent = computed(
    () => this.reviewSession().state === 'SUBMITTED',
  );
  /** The state in words, counted from the members where part of them are submitted. */
  protected readonly status = computed<StatusWord & { kind: StatusKind }>(() => {
    const { state, members } = this.reviewSession();
    switch (state) {
      case 'NOT_STARTED':
        return { ...ASSIGNMENT_STATUS_WORD.PENDING, kind: 'not-started' };
      case 'IN_PROGRESS':
        return { ...ASSIGNMENT_STATUS_WORD.IN_PROGRESS, kind: 'in-progress' };
      case 'PARTLY_SUBMITTED':
        return {
          shape: 'half',
          kind: 'in-progress',
          word: submittedForSome(
            members.filter((member) => member.status === 'SUBMITTED').length,
            members.length,
          ),
        };
      case 'SUBMITTED':
        return { ...ASSIGNMENT_STATUS_WORD.SUBMITTED, kind: 'submitted' };
    }
  });
  /** One chip for each relationship among the members, in the order they first appear. */
  protected readonly groups = computed(() => {
    const seen = [
      ...new Set(this.reviewSession().members.map((m) => m.raterGroupType)),
    ];
    return seen.map((type) => ({
      group: groupOf(type),
      text: relationshipChip(type),
    }));
  });
  /** When the latest answer was saved, in product time; '' where none is stored or all is sent. */
  protected readonly saved = computed(() => {
    const { lastSavedAt, state } = this.reviewSession();
    return lastSavedAt && state !== 'SUBMITTED'
      ? formatDateTime(lastSavedAt)
      : '';
  });
  protected readonly title = computed(() =>
    feedbackFor(this.reviewSession().members.length),
  );
  protected readonly total = computed(() => {
    const { answeredCount, questionCount } = this.reviewSession().progress;
    return questionsAnswered(outOf(answeredCount, questionCount));
  });
  protected readonly dueDate = computed(() =>
    formatDateOnly(this.reviewSession().cycle.dueDate),
  );
  protected readonly due = computed(() => dueLine(this.dueDate(), true));
  protected readonly left = computed(() =>
    daysLeft(daysBetween(this.today(), this.reviewSession().cycle.dueDate)),
  );
  protected readonly action = computed(() =>
    sessionAction(this.reviewSession().state),
  );
  /** The reviewees by name, which tell this entry's action from another's. */
  protected readonly names = computed(() =>
    namesInWords(
      this.reviewSession().members.map((member) => member.ratee.displayName),
    ),
  );
  protected readonly address = computed(() =>
    reviewSessionAddress(this.reviewSession().id),
  );

  protected whoOf(member: ReviewSessionMemberSummary): Who {
    return member.position as Who;
  }

  /** The relationship alone; how answers are shown is said once, at the start of the form. */
  protected how(member: ReviewSessionMemberSummary): string {
    return relationship(member.raterGroupType);
  }

  /** How far a member's bar is filled, 0 to 100: every question answered, required or optional. */
  protected shareOf(member: ReviewSessionMemberSummary): number {
    return member.status === 'SUBMITTED'
      ? 100
      : Math.round(answeredShare(member.progress));
  }

  /** A member's count of every question answered, or that their feedback is submitted. */
  protected count(member: ReviewSessionMemberSummary): string {
    if (member.status === 'SUBMITTED') {
      return REVIEW_SESSION.submitted;
    }
    const { answeredCount, questionCount } = member.progress;
    return questionCount > 0 ? outOf(answeredCount, questionCount) : '';
  }
}
