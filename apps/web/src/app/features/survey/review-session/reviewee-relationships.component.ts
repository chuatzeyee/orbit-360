import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AvatarComponent, formatDateTime } from '../../../shared/ui';
import type { Reviewee } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';
import { REVIEW_SESSION, headLine } from './words';

/**
 * Each reviewee by full name, with the relationship and how those answers are shown,
 * at the head of the form. It is drawn where the band is a strip,
 * which has room for initials and counts only; on a wide sheet the band's own heads
 * say the same and this list gives way.
 */
@Component({
  selector: 'app-reviewee-relationships',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent],
  styleUrl: './reviewee-relationships.component.scss',
  template: `
    <ul [attr.aria-label]="words.relationships">
      @for (reviewee of store.reviewees(); track reviewee.assignmentId) {
        <li [attr.data-who]="reviewee.position">
          <app-avatar
            size="sm"
            [name]="reviewee.name"
            [who]="reviewee.position"
          />
          <span>
            <b>{{ reviewee.name }}</b>
            <span class="how">
              {{ line(reviewee) }}
              @if (reviewee.submittedAt; as at) {
                {{ words.submitted }} {{ dateTime(at) }}.
              }
            </span>
          </span>
        </li>
      }
    </ul>
  `,
})
export class RevieweeRelationshipsComponent {
  protected readonly store = inject(ReviewSessionStore);
  protected readonly words = REVIEW_SESSION;
  protected readonly dateTime = formatDateTime;

  protected line(reviewee: Reviewee): string {
    return headLine(reviewee.raterGroupType);
  }
}
