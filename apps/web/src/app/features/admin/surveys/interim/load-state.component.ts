import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  EmptyStateComponent,
  IconComponent,
  IllustrationComponent,
  SkeletonComponent,
} from '../../../../shared/ui';
import type { LoadState } from '../survey-draft.store';

/**
 * Stand-in for the data view and alert: what stands in place of a survey that is being read, is not
 * there, or could not be read. Each is its own state: a failure
 * is never drawn as an empty form, and nothing here can save.
 */
@Component({
  selector: 'app-load-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    SkeletonComponent,
  ],
  host: { style: 'display: block' },
  template: `
    @switch (state().kind) {
      @case ('LOADING') {
        <app-skeleton [card]="true" [label]="loading()" [lines]="5" />
      }
      @case ('NOT_FOUND') {
        <div class="card state-card">
          <app-empty-state
            heading="This survey no longer exists"
            detail="It may have been deleted."
            illustration="not-found"
            icon="survey"
            tone="iris"
          >
            <a class="btn secondary" routerLink="/admin/surveys"
              ><app-icon name="back" [size]="18" />Back to surveys</a
            >
          </app-empty-state>
        </div>
      }
      @case ('FAILED') {
        <div class="card state-card failed">
          <app-illustration name="error" [size]="120" />
          @if (failure(); as message) {
            <div class="said" role="alert">
              <p class="item">{{ message.title }}</p>
              <p class="muted">{{ message.next }}</p>
            </div>
          }
          <button type="button" class="btn secondary" (click)="tryAgain.emit()">
            <app-icon name="history" [size]="18" />Try again
          </button>
        </div>
      }
    }
  `,
  styles: `
    .state-card {
      padding: var(--space-10) var(--space-6);
    }

    .failed {
      display: grid;
      justify-items: center;
      gap: var(--space-4);
      text-align: center;
    }

    .said {
      display: grid;
      gap: var(--space-1);
      max-width: 52ch;
    }

    /* Set as the empty states' titles are (display 3), so every state reads alike. */
    .said > .item {
      margin: 0;
      font: var(--type-statement);
      letter-spacing: var(--track-statement);
    }
  `,
})
export class LoadStateComponent {
  readonly state = input.required<LoadState>();
  /** What is loading, as it is said after a second: "Loading the survey". */
  readonly loading = input.required<string>();
  readonly tryAgain = output<void>();

  protected failure() {
    const state = this.state();
    return state.kind === 'FAILED' ? state.message : null;
  }
}
