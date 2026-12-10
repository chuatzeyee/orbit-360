import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
} from '@angular/core';
import type {
  RateeReportDetail,
  ReportBlockKind,
  ReportBlockView,
} from '@orbit360/contract';
import { LookService } from '../../../core/theme/look.service';
import { NeueViewBranchComponent } from './neue-view-branch.component';
import { ReportViewChoiceComponent } from './view-choice/report-view-choice.component';
import { ReportViewChoiceService } from './view-choice/report-view-choice.service';
import { AnonymityAccountComponent } from './anonymity-account.component';
import { BandLegendBlockComponent } from './blocks/band-legend-block.component';
import { ByRaterGroupBlockComponent } from './blocks/by-rater-group-block.component';
import { GroupedQuestionsBlockComponent } from './blocks/grouped-questions-block.component';
import { HighlightsBlockComponent } from './blocks/highlights-block.component';
import { PartHeadingComponent } from './blocks/part-heading.component';
import { SelfAndOthersBlockComponent } from './blocks/self-and-others-block.component';
import { StrengthsAreasBlockComponent } from './blocks/strengths-areas-block.component';
import { SummaryBlockComponent } from './blocks/summary-block.component';
import { TextBlockComponent } from './blocks/text-block.component';
import { ByCategoryComponent } from './by-category.component';
import { ByRaterGroupComponent } from './by-rater-group.component';
import { CommentsComponent } from './comments.component';
import { InstrumentReportComponent } from './instrument-report.component';
import { blockOf } from './layout-find';
import { QuestionByQuestionComponent } from './question-by-question.component';
import { RatingSpreadComponent } from './rating-spread.component';
import {
  IconComponent,
  type IconName,
  IllustrationComponent,
  WithheldBannerComponent,
} from '../../../shared/ui';
import { ReportHeadComponent } from './report-head.component';
import { WhoRespondedComponent } from './who-responded.component';

/** One block of the layout and its place in `layout.blocks`, which the chips lead to. */
interface Placed {
  readonly block: ReportBlockView;
  readonly index: number;
}

/** Blocks drawn in one line: two side by side on a wide screen, or one alone. */
interface Line {
  readonly entries: readonly Placed[];
  /** The class of the pair that holds them; `null` for a block drawn on its own. */
  readonly wrap: 'split' | 'pair' | null;
}

/** The part a line opens: its name, and the index of its first block. */
interface PartOpened {
  readonly name: string;
  readonly index: number;
}

/** The icon of each chip, by the kind of block it leads to. */
const CHIP_ICON: Readonly<Partial<Record<ReportBlockKind, IconName>>> = {
  SUMMARY: 'gauge',
  HIGHLIGHTS: 'computed',
  BY_COMPETENCY: 'chart',
  QUESTION_BY_QUESTION: 'questions',
  COMMENTS: 'quote',
  ANONYMITY_ACCOUNT: 'anonymity',
};

/** "Who responded" is the narrow card: alone, it stands in a pair of its own, as wide as one. */
const wrapOf = (entries: readonly Placed[]): Line['wrap'] => {
  const narrow = entries.some(({ block }) => block.kind === 'WHO_RESPONDED');
  if (entries.length > 1) {
    return narrow ? 'split' : 'pair';
  }
  return narrow ? 'split' : null;
};

/** The blocks after the head in lines: a block marked *beside* shares a line with the next. */
function linesOf(blocks: readonly ReportBlockView[]): readonly Line[] {
  const placed = blocks
    .map((block, index): Placed => ({ block, index }))
    .filter(({ block }) => block.kind !== 'HEAD');
  return placed.reduce<readonly Line[]>((lines, entry, at) => {
    const previous = placed[at - 1];
    const last = lines[lines.length - 1];
    if (
      previous?.block.beside &&
      last?.entries.length === 1 &&
      last.entries[0] === previous
    ) {
      const entries = [previous, entry];
      return [...lines.slice(0, -1), { entries, wrap: wrapOf(entries) }];
    }
    return [...lines, { entries: [entry], wrap: wrapOf([entry]) }];
  }, []);
}

/**
 * One person's report, drawn from one `RateeReportDetail` and from nothing else. It
 * calls nothing and knows nothing of who reads it, so an administrator, the reviewee
 * and the reviewee's manager cannot be shown different reports. It hides
 * nothing, because it is sent nothing to hide. Under the Instrument look
 * it hands the whole report to the Instrument composition; otherwise it draws Luminous.
 *
 * It draws the report's layout: the head with its chips,
 * then each block the server sends, in order, by one component for each kind, two side
 * by side where a block is marked *beside*. Every figure and sentence of a block is the
 * text the server sends; nothing here rounds, compares or leaves a block out. Where
 * nothing can be shown the server's statement is one card after the head. A
 * page projects what stands at the cover's right, marked `appReportBeside`.
 *
 * A view control stands above either composition. Under `?view=neue` the composition
 * stays drawn and Neue opens over it, full screen, from its own deferred chunks
 * (`NeueViewBranchComponent`). Every page that draws a report draws it through this
 * component, so whoever may read a report may read it in Neue.
 */
@Component({
  selector: 'app-report-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnonymityAccountComponent,
    BandLegendBlockComponent,
    ByCategoryComponent,
    ByRaterGroupBlockComponent,
    ByRaterGroupComponent,
    CommentsComponent,
    GroupedQuestionsBlockComponent,
    HighlightsBlockComponent,
    IconComponent,
    IllustrationComponent,
    InstrumentReportComponent,
    NeueViewBranchComponent,
    NgTemplateOutlet,
    PartHeadingComponent,
    QuestionByQuestionComponent,
    RatingSpreadComponent,
    ReportHeadComponent,
    ReportViewChoiceComponent,
    SelfAndOthersBlockComponent,
    StrengthsAreasBlockComponent,
    SummaryBlockComponent,
    TextBlockComponent,
    WhoRespondedComponent,
    WithheldBannerComponent,
  ],
  templateUrl: './report-view.component.html',
  styleUrl: './report-view.component.scss',
})
export class ReportViewComponent {
  readonly report = input.required<RateeReportDetail>();

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  /** The look in force: the Instrument composition under Instrument, the Luminous one otherwise. */
  protected readonly look = inject(LookService).look;

  private readonly choice = inject(ReportViewChoiceService);

  /** The view the address names: Neue under `?view=neue`, the web view otherwise. */
  protected readonly view = this.choice.view;

  /** The page of Neue's deck the address names; `null` opens the cover. */
  protected readonly page = this.choice.page;

  protected readonly head = computed(
    () => blockOf(this.report().layout, 'HEAD') ?? null,
  );

  /** The head's chips, each with the icon of the kind of block it leads to. */
  protected readonly chips = computed(() => {
    const { blocks } = this.report().layout;
    return (this.head()?.chips ?? []).map((chip) => ({
      ...chip,
      icon: CHIP_ICON[blocks[chip.blockIndex]?.kind] ?? ('report' as IconName),
    }));
  });

  protected readonly rows = computed(() =>
    linesOf(this.report().layout.blocks),
  );

  /** The parts by the index of their first block. */
  private readonly parts = computed(
    () =>
      new Map(
        this.report().layout.parts.map(({ name, firstBlockIndex }) => [
          firstBlockIndex,
          name,
        ]),
      ),
  );

  /** The part a line opens, whose heading comes before it; `null` for none. */
  protected partOf(line: Line): PartOpened | null {
    const parts = this.parts();
    const opening = line.entries.find(({ index }) => parts.has(index));
    return opening
      ? { name: parts.get(opening.index) ?? '', index: opening.index }
      : null;
  }

  /** The context of the template that draws one block, typed. */
  protected asBlock(entry: Placed): Placed {
    return entry;
  }

  /** Moves to a block without touching the address, and takes focus to its heading. */
  protected jump(event: Event, index: number): void {
    event.preventDefault();
    // A chip that names a part leads to the part's heading.
    const target =
      this.host.querySelector<HTMLElement>(`[data-part="${index}"]`) ??
      this.host.querySelector<HTMLElement>(`[data-block="${index}"]`);
    if (!target) {
      return;
    }
    const reduce = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    target.scrollIntoView({
      behavior: reduce ? 'auto' : 'smooth',
      block: 'start',
    });
    const heading = target.querySelector<HTMLElement>('h2') ?? target;
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
}
