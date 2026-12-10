import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  RateeReportDetail,
  RatingQuestionResults,
  SummaryBlockView,
} from '@orbit360/contract';
import { scaleWords } from './format-figure';
import { othersText, questionRows } from './layout-find';
import { offScaleSentence } from './report-sentences';

/**
 * The overall average with its sentence: the others' average on the main
 * scale as the summary block sends it, what it covers, the self-rating beside it and
 * who is not included. Where no rating from anyone else can be shown there is no
 * figure, and never a zero. A question on another scale is reported
 * beneath, on its own scale, with the figure its row in the layout sends.
 */
@Component({
  selector: 'app-overall-figure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (figure(); as figure) {
      <p class="figure">
        <span class="fig-xl">{{ figure.average }}</span
        >&ngsp;<span class="fig-of">{{ figure.scale }}</span>
      </p>
    }
    <div>
      <p class="lede">{{ sentence() }}</p>
      @for (sentence of offScale(); track sentence) {
        <p class="more">{{ sentence }}</p>
      }
    </div>
  `,
  styleUrl: './overall-figure.component.scss',
})
export class OverallFigureComponent {
  readonly summary = input.required<SummaryBlockView>();
  readonly report = input.required<RateeReportDetail>();

  protected readonly figure = computed(() => {
    const { others, scale } = this.summary();
    return others.outcome === 'RELEASED' && scale
      ? { average: others.text, scale: scaleWords(scale) }
      : null;
  });

  protected readonly sentence = computed(() =>
    this.summary().sentences.join(' '),
  );

  protected readonly offScale = computed(() => {
    const rows = questionRows(this.report().layout);
    return this.report()
      .questions.filter(
        (question): question is RatingQuestionResults =>
          question.type === 'RATING' && !question.isOnMainScale,
      )
      .map((question) =>
        offScaleSentence(question, othersText(rows.get(question.id))),
      )
      .filter(Boolean);
  });
}
