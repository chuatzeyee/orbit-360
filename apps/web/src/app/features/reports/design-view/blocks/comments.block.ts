// What people wrote, by question and by rater group, never pooled: a part a group, each
// comment a quotation in the writer's own words. Only an identified group is said to be
// from someone. A group whose comments are not shown has no part here, and no word of
// it: where no group of a question can be shown, one sentence says so.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type {
  CommentsGroupView,
  CommentsQuestionView,
  CommentsView,
} from '@orbit360/contract';
import { NeueQuoteComponent } from '../kit/neue-quote.component';
import { DESIGN_WORDS } from '../words';
import { blockIn, stepOf } from './block-motion';

type Released = Extract<CommentsGroupView, { outcome: 'RELEASED' }>;

interface GroupShown extends Released {
  /** The step of its first comment, counted down the block. */
  readonly first: number;
}

interface QuestionShown {
  readonly question: CommentsQuestionView;
  readonly groups: readonly GroupShown[];
}

/** More comments than this and they are set closer; this many or fewer and they are set larger. */
const MANY_OVER = 8;
const FEW_MOST = 3;

@Component({
  selector: 'app-dv-comments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueQuoteComponent],
  host: {
    class: 'dv-comments',
    '[class.nv-is-many]': 'count() > manyOver',
    '[class.nv-is-few]': 'count() > 0 && count() <= fewMost',
  },
  template: `
    @let shown = view();
    @let m = motion();
    @if (shown.empty; as empty) {
      <p class="nv-lede" [attr.data-in]="m.part">{{ empty }}</p>
    }
    @for (each of questions(); track each.question.id) {
      @if (several()) {
        <div class="dv-comments__q" [attr.data-in]="m.part">
          <h3 class="dv-h" data-size="M">{{ each.question.title }}</h3>
          <p class="dv-comments__x">{{ each.question.text }}</p>
        </div>
      }
      @for (group of each.groups; track group.raterGroupType) {
        <section
          class="dv-comments__group"
          [attr.data-group]="group.raterGroupType"
        >
          <h4
            class="dv-comments__h"
            [attr.data-in]="m.part"
            [attr.data-o]="step(group.first)"
          >
            {{ group.label }}
            @if (group.by; as by) {
              <span class="nv-sub">{{ words.from(by) }}</span>
            }
          </h4>
          <ul class="dv-comments__list">
            @for (comment of group.comments; track $index; let at = $index) {
              <li
                [attr.data-in]="m.part"
                [attr.data-o]="step(group.first + at)"
              >
                <app-neue-quote [text]="comment" />
              </li>
            }
          </ul>
        </section>
      } @empty {
        @if (!shown.empty) {
          <p class="nv-lede" [attr.data-in]="m.part">{{ words.noComment }}</p>
        }
      }
    }
    @if (shown.leftOut; as leftOut) {
      <p class="nv-notes" [attr.data-in]="m.still ? null : 'fade'">
        {{ leftOut }}
      </p>
    }
  `,
})
export class CommentsBlockComponent {
  readonly view = input.required<CommentsView>();

  protected readonly words = DESIGN_WORDS;
  protected readonly manyOver = MANY_OVER;
  protected readonly fewMost = FEW_MOST;
  protected readonly motion = computed(() => blockIn(this.view()));
  protected readonly several = computed(() => this.view().questions.length > 1);

  /** Each question with the groups whose comments are shown, and the step each group starts on. */
  protected readonly questions = computed((): readonly QuestionShown[] => {
    let before = 0;
    return this.view().questions.map((question) => ({
      question,
      groups: question.groups.flatMap((group): GroupShown[] => {
        if (group.outcome !== 'RELEASED' || group.comments.length === 0) {
          return [];
        }
        const first = before;
        before += group.comments.length;
        return [{ ...group, first }];
      }),
    }));
  });

  protected readonly count = computed(() =>
    this.questions().reduce(
      (sum, { groups }) =>
        sum + groups.reduce((n, group) => n + group.comments.length, 0),
      0,
    ),
  );

  protected step(at: number): number {
    return stepOf(this.motion().o, at);
  }
}
