import {
  ChangeDetectionStrategy,
  Component,
  inject,
} from '@angular/core';
import type { QuestionProgress } from '@orbit360/contract';
import {
  AvatarComponent,
  IconComponent,
  formatDateTime,
} from '../../../shared/ui';
import { answeredShare } from '../form/progress';
import { relationship } from '../stand-ins/words';
import type { Reviewee } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';
import {
  REVIEW_SESSION,
  answeredInWords,
  headLine,
} from './words';

/**
 * The reviewees of the form, kept in view in the session bar: a tab for each, with the completion ring round their avatar in
 * their reviewee colour, full name and count of every question answered; under 1100 pixels the names give way to
 * the rings and counts, and on a phone to the rings alone. Each entry is a button: it
 * leads to that reviewee's first unanswered required question, and its
 * name says in words everything the tab shows. Who is who, with the
 * relationship, stands at the head of the form (`app-reviewee-relationships`).
 */
@Component({
  selector: 'app-reviewee-band',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, IconComponent],
  host: {
    role: 'group',
    '[attr.aria-label]': 'words.band',
    // More than three tabs: the names give way to the rings and counts at every width.
    '[class.many]': 'store.reviewees().length > 3',
    // Five tabs: on a phone each count sits on its ring, so that all five fit the bar.
    '[class.crowd]': 'store.reviewees().length > 4',
  },
  styleUrl: './reviewee-band.component.scss',
  template: `
    @for (reviewee of store.reviewees(); track reviewee.assignmentId) {
      @let count = store.count(reviewee.assignmentId);
      <button
        type="button"
        class="head"
        [attr.data-who]="reviewee.position"
        [attr.aria-label]="nameOf(reviewee, count)"
        (click)="store.goToGapOf(reviewee.assignmentId)"
      >
        <app-avatar
          [name]="reviewee.name"
          [who]="reviewee.position"
          [progress]="shareOf(reviewee, count)"
        />
        <span class="head-t">
          <span class="head-name">{{ reviewee.name }}</span>
          <span class="head-n">
            @switch (reviewee.condition) {
              @case ('SUBMITTED') {
                <app-icon name="submitted" [size]="14" />
                <span class="head-word">{{ words.submitted }}</span>
              }
              @case ('CLOSED_NOT_SUBMITTED') {
                <span class="head-word">{{ words.notSubmitted }}</span>
              }
              @default {
                <b>{{ count.answeredCount }}</b
                >&ngsp;
                <span class="head-word">of {{ count.questionCount }}</span>
              }
            }
          </span>
          @if (reviewee.submittedAt; as at) {
            <span class="vh">{{ dateTime(at) }}</span>
          }
          <span class="head-rel">
            <span>{{ relation(reviewee) }}</span
            >
          </span>
        </span>
      </button>
    }
    <!-- What pressing an entry had to say, and that a reviewee was submitted. -->
    <p class="band-said" role="status">{{ store.said() }}</p>
  `,
})
export class RevieweeBandComponent {
  protected readonly store = inject(ReviewSessionStore);
  protected readonly words = REVIEW_SESSION;
  protected readonly dateTime = formatDateTime;

  protected relation(reviewee: Reviewee): string {
    return relationship(reviewee.raterGroupType);
  }

  /** How far the completion ring has closed, from 0 to 100: every question answered, required or optional. */
  protected shareOf(reviewee: Reviewee, count: QuestionProgress): number {
    return reviewee.condition === 'SUBMITTED' ? 100 : answeredShare(count);
  }

  /** The entry's accessible name: everything its head shows, in words. */
  protected nameOf(reviewee: Reviewee, count: QuestionProgress): string {
    const state = {
      EDITABLE: answeredInWords(count.answeredCount, count.questionCount),
      SUBMITTED: [
        REVIEW_SESSION.submitted,
        formatDateTime(reviewee.submittedAt),
      ]
        .filter(Boolean)
        .join(' '),
      CLOSED_NOT_SUBMITTED: REVIEW_SESSION.notSubmitted,
    }[reviewee.condition];
    return `${reviewee.name}. ${headLine(reviewee.raterGroupType)} ${state}.`;
  }
}
