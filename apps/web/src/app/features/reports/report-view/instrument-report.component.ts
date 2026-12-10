import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
} from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import { TICK_COLOUR, type TickTone } from '../../../shared/ui';

/** The gauge beside the overall figure and the dial of the responses counted, in pixels. */
const GAUGE_SIZE = 112;
const WHO_DIAL_SIZE = 150;

import {
  type HeadMeta,
  IconComponent,
  InstrumentHeadComponent,
  TickDialComponent,
  TickStripComponent,
  uniqueName,
} from '../../../shared/ui';
import { AnonymityAccountComponent } from './anonymity-account.component';
import { BandLegendBlockComponent } from './blocks/band-legend-block.component';
import { ByRaterGroupBlockComponent } from './blocks/by-rater-group-block.component';
import { GroupedQuestionsBlockComponent } from './blocks/grouped-questions-block.component';
import { SelfAndOthersBlockComponent } from './blocks/self-and-others-block.component';
import { StrengthsAreasBlockComponent } from './blocks/strengths-areas-block.component';
import { TextBlockComponent } from './blocks/text-block.component';
import { ByCategoryComponent } from './by-category.component';
import { CommentsComponent } from './comments.component';
import { scaleEnds } from './format-figure';
import { InstrumentDotPlotComponent } from './instrument-dot-plot.component';
import {
  partsByIndex,
  partsOpened,
  placeBlocks,
} from './instrument-report-layout';
import {
  HIGHLIGHT_BAND,
  HIGHLIGHT_LABEL,
  dotRows,
  respondedDial,
  respondedLines,
  responsesCounted,
  summaryDial,
  summaryFigures,
} from './instrument-report-rows';
import { jumpToBlock } from './jump-to-block';
import { blockOf } from './layout-find';
import { QuestionByQuestionComponent } from './question-by-question.component';
import { RatingSpreadComponent } from './rating-spread.component';
import { headLede, resultsComputed, splitByGroup } from './report-sentences';

/**
 * One person's report in the Instrument look, drawn
 * from one `RateeReportDetail` and from nothing else, like the Luminous composition it
 * stands beside: the head with the reviewee's name as the one Fraunces title and the
 * cycle, release, responses and computed date in its strip; the tabs the layout's chips
 * give; the four figures in a row; the note of a group kept private; the dot plot of
 * every rater group by category with "Who responded" as tick strips and the highlights
 * beside it; "By category" beside the spread; then every other block the layout sends,
 * in its order, by the same components as the Luminous composition. No icon tiles,
 * hairlines and no shadows. The page projects what stands beside the head (the export).
 *
 * `summary` chooses how the top of the report is composed. `figures` is the design's:
 * the four figures in one row, the dot plot beside "Who responded" and the highlights.
 * `cards` is the Luminous summary drawn Instrument's way, for the Instrument x Luminous
 * look: the four figures as hairline panels with a tick gauge beside the overall figure,
 * the highlights as a two-by-two of panels edged in their band's colour beside "Who
 * responded" with a dial of the responses counted, then the dot plot on its own.
 */
@Component({
  selector: 'app-instrument-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnonymityAccountComponent,
    BandLegendBlockComponent,
    ByCategoryComponent,
    ByRaterGroupBlockComponent,
    CommentsComponent,
    GroupedQuestionsBlockComponent,
    IconComponent,
    InstrumentDotPlotComponent,
    InstrumentHeadComponent,
    QuestionByQuestionComponent,
    RatingSpreadComponent,
    SelfAndOthersBlockComponent,
    StrengthsAreasBlockComponent,
    TextBlockComponent,
    TickDialComponent,
    TickStripComponent,
  ],
  templateUrl: './instrument-report.component.html',
  styleUrl: './instrument-report.component.scss',
})
export class InstrumentReportComponent {
  readonly report = input.required<RateeReportDetail>();
  /** How the top of the report is composed: the design's row of figures, or the cards. */
  readonly summary = input<'figures' | 'cards'>('figures');

  protected readonly gaugeSize = GAUGE_SIZE;
  protected readonly whoDialSize = WHO_DIAL_SIZE;

  /** The colour a group's dot takes, the same as its ticks. */
  protected dotColour(tone: TickTone): string {
    return TICK_COLOUR[tone];
  }

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  protected readonly ids = {
    byGroup: uniqueName('by-group'),
    who: uniqueName('who-responded'),
    highlights: uniqueName('highlights'),
  };

  protected readonly head = computed(
    () => blockOf(this.report().layout, 'HEAD') ?? null,
  );

  protected readonly chips = computed(() => this.head()?.chips ?? []);

  /** Under the title: the role and cycle, whether released, the responses counted, when computed, the template. */
  protected readonly meta = computed<readonly HeadMeta[]>(() => {
    const shown = this.report();
    const counted = responsesCounted(shown.groups);
    const template = this.head()?.templateLine ?? '';
    return [
      { text: headLede(shown) },
      shown.resultsReleased
        ? { text: 'Released', tone: 'live' }
        : { text: 'Not released', tone: 'muted' },
      ...(counted ? [{ text: counted }] : []),
      { text: resultsComputed(shown.resultsComputedAt), tone: 'muted' },
      ...(template ? [{ text: template, tone: 'muted' as const }] : []),
    ];
  });

  /** The dot plot stands for "By rater group" under the standard template with combined figures. */
  private readonly drawsDotPlot = computed(
    () => this.report().template.isStandard && this.report().combined !== null,
  );

  protected readonly placed = computed(() =>
    placeBlocks(this.report().layout, this.drawsDotPlot()),
  );

  protected readonly figures = computed(() => {
    const summary = this.placed().summary;
    return summary ? summaryFigures(summary.block, this.report()) : [];
  });

  protected readonly responded = computed(() =>
    respondedLines(this.report(), this.placed().who?.block ?? null),
  );

  /** The gauge beside the overall figure, where the server places one. */
  protected readonly gauge = computed(() => {
    const summary = this.placed().summary;
    return summary ? summaryDial(summary.block) : null;
  });

  /** The dial of the responses counted, shared out among the groups in their tones. */
  protected readonly whoDial = computed(() => respondedDial(this.responded()));
  protected readonly whoTotal = computed(() =>
    this.responded().reduce((sum, line) => sum + (line.count ?? 0), 0),
  );

  protected readonly counted = computed(() =>
    responsesCounted(this.report().groups),
  );

  protected readonly highlights = computed(() =>
    (this.placed().highlights?.block.items ?? []).map((item) => ({
      ...item,
      label: HIGHLIGHT_LABEL[item.kind],
      band: HIGHLIGHT_BAND[item.kind],
    })),
  );

  protected readonly dots = computed(() => {
    const { byGroup, highlights } = this.placed();
    const combined = this.report().combined;
    return byGroup && combined
      ? dotRows(byGroup.block, combined, highlights?.block ?? null)
      : [];
  });

  /** Under the dot plot's title: what its rows are. */
  protected readonly dotsNote = computed(() =>
    splitByGroup(Math.max(1, this.dots().length - 1)),
  );

  protected readonly scaleNote = computed(() => {
    const combined = this.report().combined;
    return combined ? scaleEnds(combined.mainScale) : '';
  });

  /** The caption of the table that stands for the dot plot. */
  protected readonly dotsSummary = computed(() => {
    const combined = this.report().combined;
    return combined
      ? `Average rating by category and rater group, on a scale of ${combined.mainScale.min} to ${combined.mainScale.max}`
      : '';
  });

  private readonly parts = computed(() => partsByIndex(this.report().layout));

  /**
   * The parts the singled-out blocks open, by the place that draws them, so that each
   * part's heading stands once before its first block wherever that block is drawn.
   */
  protected readonly opens = computed(() => {
    const parts = this.parts();
    const places = this.placed();
    return {
      summary: partsOpened(parts, [places.summary]),
      notice: partsOpened(parts, [places.notice]),
      main: partsOpened(parts, [places.byGroup, places.who, places.highlights]),
      pair: partsOpened(parts, [places.byCategory, places.spread]),
    };
  });

  /** The part a block of the rest opens, whose heading comes before it; `null` for none. */
  protected partOf(index: number): string | null {
    return this.parts().get(index) ?? null;
  }

  protected jump(event: Event, index: number): void {
    jumpToBlock(this.host, event, index);
  }
}
