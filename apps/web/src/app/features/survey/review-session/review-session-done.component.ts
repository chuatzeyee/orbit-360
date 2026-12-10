import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { LandingEntry } from '@orbit360/contract';
import { catchError, of } from 'rxjs';
import {
  AvatarComponent,
  CardComponent,
  formatDateOnly,
  formatDateTime,
} from '../../../shared/ui';
import { formAddress } from '../addresses';
import { NextStepsComponent } from '../confirmation/next-steps.component';
import {
  type StillToDo,
  SubmittedHeroComponent,
} from '../confirmation/submitted-hero.component';
import { AssignmentsApi } from '../data/assignments.api';
import { factsOf, stillToDo } from '../landing/landing-sentence';
import {
  CONFIRMATION,
  entryAction,
  nextAssignment,
  nextReviewSession,
  submittedAndFinal,
  thingsLeft,
} from '../words';
import { reviewSessionAddress } from './review-session.api';
import type { Reviewee } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';
import { allSubmitted, countInWords, sessionAction } from './words';

/** The first thing still to do, as the hero says it and leads to it. */
function nextOf(entry: LandingEntry): NonNullable<StillToDo['next']> {
  const due = formatDateOnly(factsOf(entry).cycle.dueDate);
  switch (entry.kind) {
    case 'ASSIGNMENT': {
      const { id, ratee, raterGroupType, status } = entry.assignment;
      const self = raterGroupType === 'SELF';
      return {
        sentence: nextAssignment(ratee.displayName, self, due),
        words: entryAction(status === 'IN_PROGRESS', self),
        address: formAddress(id),
      };
    }
    case 'REVIEW_SESSION': {
      const { id, members, state } = entry.reviewSession;
      return {
        sentence: nextReviewSession(members.length, due),
        words: sessionAction(state),
        address: reviewSessionAddress(id),
      };
    }
  }
}

/**
 * What the form gives way to once every reviewee has been submitted in this visit: that the feedback for all of them has been submitted, when, that it is
 * final, and what was submitted for each. What is still asked of the rater is read
 * from the route; the confirmation itself is never withheld for it.
 */
@Component({
  selector: 'app-review-session-done',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    CardComponent,
    NextStepsComponent,
    SubmittedHeroComponent,
  ],
  styleUrl: './review-session-done.component.scss',
  template: `
    <app-submitted-hero [heading]="heading()" [lede]="lede()" [left]="left()" />
    <app-card
      class="rise"
      style="--n: 1"
      [heading]="words.whatWasSubmitted"
      icon="report-file"
      tone="royal"
    >
      <ul class="sent">
        @for (reviewee of store.reviewees(); track reviewee.assignmentId) {
          <li [attr.data-who]="reviewee.position">
            <app-avatar [name]="reviewee.name" [who]="reviewee.position" />
            <span>
              <b>{{ reviewee.name }}</b>
              <span class="how">{{ sent(reviewee) }}</span>
            </span>
          </li>
        }
      </ul>
    </app-card>
    @if (store.detail(); as detail) {
      <app-card
        class="rise"
        style="--n: 2"
        heading="What happens next"
        icon="milestone"
        tone="amber"
      >
        <app-next-steps
          [sentAt]="lastAt()"
          [dueDate]="detail.cycle.dueDate"
          [minimum]="minimum()"
        />
      </app-card>
    }
  `,
})
export class ReviewSessionDoneComponent {
  protected readonly store = inject(ReviewSessionStore);
  protected readonly words = CONFIRMATION;

  /** Everything asked of the person; null until it is read, and where it cannot be. */
  private readonly asked = toSignal(
    inject(AssignmentsApi)
      .landing()
      .pipe(catchError(() => of(null))),
    { initialValue: null },
  );

  protected readonly heading = computed(() =>
    allSubmitted(this.store.reviewees().length),
  );
  /** When the last reviewee was submitted. */
  protected readonly lastAt = computed(
    () =>
      this.store
        .reviewees()
        .map((reviewee) => reviewee.submittedAt)
        .filter((at) => at !== null)
        .sort()
        .at(-1) ?? null,
  );
  /** The smallest minimum among the anonymous reviewees; null where none is anonymous. */
  protected readonly minimum = computed(() => {
    const minimums = this.store
      .reviewees()
      .map((reviewee) => reviewee.anonymity.minimum)
      .filter((minimum) => minimum !== null);
    return minimums.length > 0 ? Math.min(...minimums) : null;
  });
  protected readonly lede = computed(() => {
    const last = this.lastAt();
    return last
      ? submittedAndFinal(formatDateTime(last))
      : '';
  });
  /** What is still to do: how many things, and the first of them. */
  protected readonly left = computed<StillToDo | null>(() => {
    const page = this.asked();
    if (!page) {
      return null;
    }
    const toDo = stillToDo(page);
    return toDo.length === 0
      ? { heading: CONFIRMATION.everything, next: null }
      : { heading: thingsLeft(toDo.length), next: nextOf(toDo[0]) };
  });

  /** "12 of 12 required answers". */
  protected sent(reviewee: Reviewee): string {
    const count = this.store.count(reviewee.assignmentId);
    return countInWords(count.answered, count.required);
  }
}
