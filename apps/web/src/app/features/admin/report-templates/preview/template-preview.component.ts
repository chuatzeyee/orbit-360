import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import {
  REPORT_EXAMPLES,
  type CycleId,
  type CycleSummary,
  type DefinitionProblem,
  type RateeReportSummary,
  type ReportExample,
  type ReportPreview,
  type ReportPreviewRequest,
  type ReportTemplateDefinition,
  type ReportTemplateId,
  type ReportTemplateVersionId,
  type UserId,
} from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  BusyDirective,
  FIELD,
  IconComponent,
  SegmentedComponent,
  type Segment,
  SkeletonComponent,
} from '../../../../shared/ui';
import { HowWorkedOutComponent } from '../../../reports/report-view/blocks/how-worked-out.component';
import { ReportViewComponent } from '../../../reports/report-view/report-view.component';
import type { TemplateMessage } from '../template-messages';
import { figuresToExplain, questionNamesOf } from './preview-figures';
import { EXAMPLES, PREVIEW, previewMessageFor } from './preview-words';
import { PreviewApi } from './preview.api';

type SourceKind = 'EXAMPLE' | 'CYCLE';

/** A list read for the chooser. */
type Listed<T> =
  | { readonly kind: 'IDLE' | 'LOADING' }
  | { readonly kind: 'READY'; readonly items: readonly T[] }
  | { readonly kind: 'FAILED'; readonly message: TemplateMessage };

/** Where the preview stands: not asked, being built, shown, or refused. */
export type PreviewResult =
  | { readonly kind: 'IDLE' | 'LOADING' }
  | {
      readonly kind: 'SHOWN';
      readonly preview: ReportPreview;
      /** The definition it was built from, to tell when the template has changed since. */
      readonly definition: ReportTemplateDefinition;
      /** The example data's words; `null` for a cycle's. */
      readonly example: string | null;
    }
  | {
      readonly kind: 'DOES_NOT_FIT';
      readonly problems: readonly DefinitionProblem[];
    }
  | { readonly kind: 'REFUSED'; readonly message: TemplateMessage };

/**
 * The preview pane of the editor: a
 * source chooser (example data, or a closed cycle with computed results and one of its
 * people), then the report the definition as it stands would build, under a banner
 * "Preview: not what readers see" and, for example data, "Example data" naming it. Beneath it, "How this is worked out" for every average. Nothing
 * is asked of the server until the administrator asks for the preview; a template that
 * does not fit the data lists its problems and shows no report.
 */
@Component({
  selector: 'app-template-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BusyDirective,
    FIELD,
    HowWorkedOutComponent,
    IconComponent,
    ReportViewComponent,
    SegmentedComponent,
    SkeletonComponent,
  ],
  templateUrl: './template-preview.component.html',
  styleUrl: './template-preview.component.scss',
})
export class TemplatePreviewComponent {
  readonly definition = input.required<ReportTemplateDefinition>();
  /** The template previewed; `null` for a definition never saved. */
  readonly templateId = input<ReportTemplateId | null>(null);
  /** The version previewed; `null` for a draft. */
  readonly templateVersionId = input<ReportTemplateVersionId | null>(null);
  /** True for a template written for one survey: example data has none of its questions, so only that survey's closed cycles are offered. */
  readonly forOneSurvey = input(false);

  private readonly api = inject(PreviewApi);

  protected readonly words = PREVIEW;
  protected readonly examples = REPORT_EXAMPLES.map((value) => ({
    value,
    label: EXAMPLES[value],
  }));
  protected readonly sources: readonly Segment[] = [
    { value: 'EXAMPLE', label: PREVIEW.example, icon: 'sections' },
    { value: 'CYCLE', label: PREVIEW.cycle, icon: 'cycle' },
  ];

  protected readonly source = signal<SourceKind>('EXAMPLE');
  protected readonly example = signal<ReportExample>('CYCLE_A');
  protected readonly cycles = signal<Listed<CycleSummary>>({ kind: 'IDLE' });
  protected readonly cycleId = signal<CycleId | null>(null);
  protected readonly ratees = signal<Listed<RateeReportSummary>>({
    kind: 'IDLE',
  });
  protected readonly rateeId = signal<UserId | null>(null);
  protected readonly result = signal<PreviewResult>({ kind: 'IDLE' });

  private readonly calls: Subscription[] = [];

  /** Whether the chosen source is complete enough to ask for. */
  protected readonly ready = computed(
    () =>
      this.source() === 'EXAMPLE' ||
      (this.cycleId() !== null && this.rateeId() !== null),
  );
  protected readonly outOfDate = computed(() => {
    const result = this.result();
    return result.kind === 'SHOWN' && result.definition !== this.definition();
  });
  protected readonly explained = computed(() => {
    const result = this.result();
    if (result.kind !== 'SHOWN') return [];
    return figuresToExplain(result.preview.report, result.definition);
  });
  protected readonly questionName = computed(() => {
    const result = this.result();
    return result.kind === 'SHOWN'
      ? questionNamesOf(result.preview.report, result.definition)
      : (id: string) => id;
  });

  constructor() {
    effect(() => {
      if (this.forOneSurvey() && this.source() === 'EXAMPLE') {
        untracked(() => this.chooseSource('CYCLE'));
      }
    });
    inject(DestroyRef).onDestroy(() =>
      this.calls.forEach((c) => c.unsubscribe()),
    );
  }

  protected chooseSource(value: string | undefined): void {
    const kind: SourceKind = value === 'CYCLE' ? 'CYCLE' : 'EXAMPLE';
    this.source.set(kind);
    if (kind === 'CYCLE' && this.cycles().kind === 'IDLE') this.readCycles();
  }

  protected chooseExample(event: Event): void {
    const value = valueOf(event);
    const found = REPORT_EXAMPLES.find((example) => example === value);
    if (found) this.example.set(found);
  }

  protected chooseCycle(event: Event): void {
    const value = valueOf(event);
    this.cycleId.set(value === '' ? null : (value as CycleId));
    this.rateeId.set(null);
    this.ratees.set({ kind: 'IDLE' });
    if (value !== '') this.readRatees(value as CycleId);
  }

  protected chooseRatee(event: Event): void {
    const value = valueOf(event);
    this.rateeId.set(value === '' ? null : (value as UserId));
  }

  protected show(): void {
    const request = this.request();
    if (!request || this.result().kind === 'LOADING') return;
    const example =
      request.source.kind === 'EXAMPLE'
        ? EXAMPLES[request.source.example]
        : null;
    this.result.set({ kind: 'LOADING' });
    this.keep(
      this.api.preview(request).subscribe({
        next: (preview) =>
          this.result.set({
            kind: 'SHOWN',
            preview,
            definition: request.definition,
            example: preview.isExampleData ? example : null,
          }),
        error: (error: unknown) => this.result.set(refusalOf(error)),
      }),
    );
  }

  protected readonly retryCycles = (): void => this.readCycles();

  private request(): ReportPreviewRequest | null {
    const base = {
      definition: this.definition(),
      templateId: this.templateId(),
      templateVersionId: this.templateVersionId(),
    };
    if (this.source() === 'EXAMPLE') {
      return { ...base, source: { kind: 'EXAMPLE', example: this.example() } };
    }
    const cycleId = this.cycleId();
    const rateeId = this.rateeId();
    return cycleId && rateeId
      ? { ...base, source: { kind: 'CYCLE', cycleId, rateeId } }
      : null;
  }

  private readCycles(): void {
    this.cycles.set({ kind: 'LOADING' });
    this.keep(
      this.api.closedCycles().subscribe({
        next: ({ items }) =>
          this.cycles.set({
            kind: 'READY',
            items: items.filter((cycle) => cycle.resultsComputedAt !== null),
          }),
        error: (error: unknown) =>
          this.cycles.set({
            kind: 'FAILED',
            message: previewMessageFor(error),
          }),
      }),
    );
  }

  private readRatees(cycleId: CycleId): void {
    this.ratees.set({ kind: 'LOADING' });
    this.keep(
      this.api.ratees(cycleId).subscribe({
        next: ({ items }) => this.ratees.set({ kind: 'READY', items }),
        error: (error: unknown) =>
          this.ratees.set({
            kind: 'FAILED',
            message: previewMessageFor(error),
          }),
      }),
    );
  }

  private keep(call: Subscription): void {
    this.calls.push(call);
  }
}

function valueOf(event: Event): string {
  return (event.target as HTMLSelectElement).value;
}

/** A refused preview: the problems where the template does not fit, else the code's words. */
function refusalOf(error: unknown): PreviewResult {
  const problems =
    error instanceof ApiFailure
      ? error.detailsFor('REPORT_TEMPLATE_DOES_NOT_FIT')?.problems
      : undefined;
  return problems
    ? { kind: 'DOES_NOT_FIT', problems: distinctMessages(problems) }
    : { kind: 'REFUSED', message: previewMessageFor(error) };
}

/** One line per distinct message: a question named by several competencies and maps is said once. */
function distinctMessages(
  problems: readonly DefinitionProblem[],
): readonly DefinitionProblem[] {
  const seen = new Set<string>();
  return problems.filter((problem) =>
    seen.has(problem.message) ? false : (seen.add(problem.message), true),
  );
}
