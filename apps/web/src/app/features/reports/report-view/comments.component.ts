import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  CommentCell,
  CommentsBlockView,
  RateeReportDetail,
  ReportGroup,
  TextQuestionResults,
  WithheldMarker,
} from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../shared/ui';
import { GROUP_GLYPH } from './group-glyph';
import { commentCaption } from './report-sentences';
import { noResponse } from './stand-ins/anonymity-words';
import { GROUP_NAME } from './stand-ins/group-words';
import { NotShownComponent } from './stand-ins/not-shown.component';

/** What one rater group has under one question: its comments, the notice in their place, or that there is none. */
type Entry = {
  readonly type: ReportGroup['raterGroupType'];
  readonly name: string;
} & (
  | {
      readonly kind: 'COMMENTS';
      readonly caption: string;
      readonly comments: readonly string[];
    }
  | {
      readonly kind: 'NOT_SHOWN';
      readonly marker: WithheldMarker;
      readonly first: boolean;
    }
  | { readonly kind: 'NONE'; readonly sentence: string }
);

/**
 * The comments: question by question and, under each, by rater group in
 * the fixed order, never pooled. The reviewee's own are worded by name, the manager's
 * carry the manager's name, an anonymous group's carry their number and nothing that
 * says who wrote them. A comment is interpolated as text with its line breaks kept:
 * nothing in it is read as markup or made a link. Under a template, only
 * the questions and groups its block shows, and one sentence naming the groups the
 * template leaves out, said as its choice and never as withheld.
 */
@Component({
  selector: 'app-comments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, NotShownComponent],
  host: { role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="card-h">
      <span class="tile t-orchid" aria-hidden="true"
        ><app-icon name="quote"
      /></span>
      <div class="h">
        <h2 class="item" [id]="id">{{ block()?.title ?? 'Comments' }}</h2>
        <p class="small">Shown word for word.</p>
      </div>
    </div>
    <div class="card-b">
      @if (block()?.leftOut; as leftOut) {
        <p class="small left-out">{{ leftOut }}</p>
      }
      @for (question of questions(); track question.id) {
        <section class="cq">
          <h3 class="statement">{{ question.text }}</h3>
          <div class="cgroups">
            @for (entry of question.entries; track entry.type) {
              <div class="cgroup" [attr.data-group]="entry.type">
                <div class="glab">
                  <h4>
                    <span class="gi" aria-hidden="true"
                      ><app-icon [name]="glyph[entry.type]" [size]="14"
                    /></span>
                    {{ entry.name }}
                  </h4>
                  @if (entry.kind === 'COMMENTS') {
                    <p class="small">{{ entry.caption }}</p>
                  }
                </div>
                <div class="c">
                  @switch (entry.kind) {
                    @case ('COMMENTS') {
                      @for (comment of entry.comments; track $index) {
                        <p class="comment">{{ comment }}</p>
                      }
                    }
                    @case ('NOT_SHOWN') {
                      <app-not-shown
                        [marker]="entry.marker"
                        [reassure]="entry.first"
                        [compact]="entry.marker.reason === 'TOO_FEW_RESPONSES'"
                      />
                    }
                    @default {
                      <p class="none">{{ entry.sentence }}</p>
                    }
                  }
                </div>
              </div>
            }
          </div>
        </section>
      }
    </div>
  `,
  styleUrl: './comments.component.scss',
})
export class CommentsComponent {
  readonly report = input.required<RateeReportDetail>();
  /** The block of the layout: the text questions and groups it shows, and the sentence for the groups its template leaves out. */
  readonly block = input<CommentsBlockView | null>(null);

  protected readonly id = uniqueName('comments');
  protected readonly glyph = GROUP_GLYPH;

  protected readonly questions = computed(() => {
    const report = this.report();
    const block = this.block();
    const asked = (id: string) =>
      !block || (block.questionIds as readonly string[]).includes(id);
    const chosen = (cell: CommentCell) =>
      !block || block.groups.includes(cell.raterGroupType);
    let noticed = false;
    return report.questions
      .filter(
        (question): question is TextQuestionResults =>
          question.type === 'TEXT' && asked(question.id),
      )
      .map((question) => ({
        id: question.id,
        text: question.text,
        entries: question.cells.filter(chosen).map((cell): Entry => {
          const entry = entryOf(cell, report, !noticed);
          noticed ||= entry.kind === 'NOT_SHOWN';
          return entry;
        }),
      }));
  });
}

function entryOf(
  cell: CommentCell,
  { groups, ratee }: RateeReportDetail,
  first: boolean,
): Entry {
  const type = cell.raterGroupType;
  const name = type === 'SELF' ? 'Self-assessment' : GROUP_NAME[type];
  const group = groups.find((entry) => entry.raterGroupType === type);
  if (cell.outcome === 'WITHHELD') {
    return { type, name, kind: 'NOT_SHOWN', marker: cell, first };
  }
  if (cell.outcome === 'RELEASED' && group) {
    return {
      type,
      name,
      kind: 'COMMENTS',
      caption: commentCaption(group, cell, ratee),
      comments: cell.comments,
    };
  }
  return {
    type,
    name,
    kind: 'NONE',
    sentence:
      cell.outcome === 'NO_ANSWER' && group?.outcome === 'NO_RESPONSE'
        ? noResponse(cell.raterGroupType)
        : 'No answer',
  };
}
