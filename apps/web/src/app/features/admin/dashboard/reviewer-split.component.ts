import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { ActiveCycleHome } from '@orbit360/contract';
import { IconComponent, type IconName, uniqueName } from '../../../shared/ui';
import { RATER_PROGRESS_WORD } from '../users/stand-ins';
import { REVIEWERS } from './dashboard-words';

/**
 * How many reviewers have finished, are part-way and have not started, as
 * a card. The three counts are the server's and are stated in text; the bar only draws
 * them, emerald, amber and the bare track, with a key in words and an icon for each.
 */
@Component({
  selector: 'app-reviewer-split',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'card',
    role: 'complementary',
    '[attr.aria-labelledby]': 'headingId',
  },
  template: `
    <div class="card-h">
      <span class="tile t-iris"><app-icon name="people" /></span>
      <div class="h">
        <h2 class="item" [id]="headingId">{{ heading() }}</h2>
        <span class="small">{{ words.note }}</span>
      </div>
    </div>
    <div class="card-b">
      @if (view().raterCount > 0) {
        <span
          class="meter lg"
          role="img"
          [attr.aria-label]="splitLabel()"
          [style.--v]="share(view().ratersFinishedCount)"
          [style.--v2]="share(view().ratersPartDoneCount)"
          ><i></i><i class="part"></i
        ></span>
      }
      <ul class="key">
        @for (line of lines(); track line.word) {
          <li>
            <span class="tile sm" [class]="line.tone"
              ><app-icon [name]="line.icon" [size]="16"
            /></span>
            {{ line.word }}<b>{{ line.count }}</b>
          </li>
        }
      </ul>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
    }

    .card-b {
      flex: 1;
    }

    .meter > i:first-child {
      --bc: var(--emerald);
    }

    .key {
      display: grid;
      margin-top: var(--space-4);
    }

    .key li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: 10px 0;
      border-bottom: var(--border-hair);
      font: var(--type-dense);
      color: var(--ink-2);
    }

    .key li:last-child {
      border-bottom: 0;
      padding-bottom: 0;
    }

    .key b {
      margin-left: auto;
      font: var(--type-figure-sm);
      font-variant-numeric: var(--numerals);
      color: var(--ink);
    }
  `,
})
export class ReviewerSplitComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = REVIEWERS;
  protected readonly headingId = uniqueName('reviewers');

  protected readonly heading = computed(() =>
    REVIEWERS.heading(this.view().raterCount),
  );
  protected readonly lines = computed(() => {
    const view = this.view();
    const lines: readonly {
      word: string;
      count: number;
      icon: IconName;
      tone: string;
    }[] = [
      {
        word: RATER_PROGRESS_WORD.FINISHED,
        count: view.ratersFinishedCount,
        icon: 'submitted',
        tone: 't-emerald',
      },
      {
        word: RATER_PROGRESS_WORD.PART_DONE,
        count: view.ratersPartDoneCount,
        icon: 'in-progress',
        tone: 't-amber',
      },
      {
        word: RATER_PROGRESS_WORD.NOT_STARTED,
        count: view.ratersNotStartedCount,
        icon: 'not-started',
        tone: 't-slate',
      },
    ];
    return lines;
  });
  protected readonly splitLabel = computed(() => {
    const view = this.view();
    return REVIEWERS.split(
      view.raterCount,
      view.ratersFinishedCount,
      view.ratersPartDoneCount,
      view.ratersNotStartedCount,
    );
  });

  /** How much of the bar a count takes: a drawing of the count, which is itself in text. */
  protected share(count: number): number {
    return (count / this.view().raterCount) * 100;
  }
}
