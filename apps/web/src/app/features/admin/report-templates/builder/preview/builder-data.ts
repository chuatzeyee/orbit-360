import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import {
  isReportExample,
  type CycleId,
  type CycleSummary,
  type DefinitionProblem,
  type RateeReportDetail,
  type RateeReportSummary,
  type ReportDesign,
  type ReportExample,
  type ReportTemplateId,
  type UserId,
} from '@orbit360/contract';
import {
  reportDesignDefaultsBlankDesign as blank,
  reportDesignDefaultsMake as make,
} from '@orbit360/engine';
import type { Subscription } from 'rxjs';
import { ApiFailure } from '../../../../../core/api/api-failure';
import { PreviewApi } from '../../preview/preview.api';
import { type TemplateMessage, messageFor } from '../../template-messages';

/** The results a design is drawn with: made-up ones, or one person's in a closed run. */
export type DataSource =
  | { readonly kind: 'EXAMPLE'; readonly example: ReportExample }
  | {
      readonly kind: 'CYCLE';
      readonly cycleId: CycleId;
      readonly rateeId: UserId;
    };

export type DataState =
  | { readonly kind: 'NONE' }
  | { readonly kind: 'LOADING' }
  | {
      readonly kind: 'READY';
      readonly source: DataSource;
      readonly report: RateeReportDetail;
    }
  | {
      readonly kind: 'REFUSED';
      readonly message: TemplateMessage;
      readonly problems: readonly DefinitionProblem[];
    };

export type Listed<T> =
  | { readonly kind: 'IDLE' }
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'READY'; readonly items: readonly T[] }
  | { readonly kind: 'FAILED'; readonly message: TemplateMessage };

/**
 * What is asked for in place of the design being built: the blank design
 * with this design's data settings and every comment. The reply is a report
 * of released results, as any reader's is; the builder then draws the design
 * from it on every edit, with the engine, and asks for nothing more.
 */
export function probeOf(design: ReportDesign): ReportDesign {
  return {
    ...blank.BLANK_REPORT_DESIGN,
    data: design.data,
    pages: [
      ...blank.BLANK_REPORT_DESIGN.pages,
      make.pageOf('probe', 'Comments', 'PAPER', [
        {
          ...make.at('probe-comments', 1, 12),
          kind: 'COMMENTS',
          questions: 'ALL',
          groups: null,
          perPage: null,
        },
      ]),
    ],
  };
}

const KEPT = 'orbit.builder.results.';

/**
 * Which results were last chosen for a template, kept for the browser
 * session so that a reload draws with them again. Only which run and whose
 * is kept, never a result: the report is asked for afresh.
 */
export function rememberedSource(templateId: string): DataSource | null {
  try {
    const kept: unknown = JSON.parse(
      sessionStorage.getItem(KEPT + templateId) ?? 'null',
    );
    if (typeof kept !== 'object' || kept === null) return null;
    const { kind, example, cycleId, rateeId } = kept as Record<string, unknown>;
    if (kind === 'EXAMPLE' && isReportExample(example)) {
      return { kind, example };
    }
    return kind === 'CYCLE' &&
      typeof cycleId === 'string' &&
      typeof rateeId === 'string'
      ? { kind, cycleId: cycleId as CycleId, rateeId: rateeId as UserId }
      : null;
  } catch {
    return null;
  }
}

function remember(templateId: string, source: DataSource): void {
  try {
    sessionStorage.setItem(KEPT + templateId, JSON.stringify(source));
  } catch {
    // Storage is off or full: the choice lasts until the page is left.
  }
}

/**
 * The results the canvas and the preview draw with, read once a source and
 * kept. It holds released cells only: a report as delivered.
 */
@Injectable()
export class BuilderData {
  private readonly api = inject(PreviewApi);

  readonly state = signal<DataState>({ kind: 'NONE' });
  readonly cycles = signal<Listed<CycleSummary>>({ kind: 'IDLE' });
  readonly ratees = signal<Listed<RateeReportSummary>>({ kind: 'IDLE' });

  private reading: Subscription | null = null;
  private readonly lists: Subscription[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.reading?.unsubscribe();
      this.lists.forEach((call) => call.unsubscribe());
    });
  }

  /** Reads a report of the source for a design's data settings. */
  read(
    design: ReportDesign,
    source: DataSource,
    templateId: ReportTemplateId | null,
  ): void {
    this.reading?.unsubscribe();
    this.state.set({ kind: 'LOADING' });
    this.reading = this.api
      .preview({
        definition: probeOf(design),
        templateId,
        templateVersionId: null,
        source,
      })
      .subscribe({
        next: ({ report }) => {
          if (templateId !== null) remember(templateId, source);
          this.state.set({ kind: 'READY', source, report });
        },
        error: (error: unknown) =>
          this.state.set({
            kind: 'REFUSED',
            message: messageFor(error, 'PREVIEW'),
            problems:
              error instanceof ApiFailure
                ? (error.detailsFor('REPORT_TEMPLATE_DOES_NOT_FIT')?.problems ??
                  [])
                : [],
          }),
      });
  }

  /** The closed runs whose results are computed. */
  readCycles(): void {
    if (this.cycles().kind === 'LOADING' || this.cycles().kind === 'READY') {
      return;
    }
    this.cycles.set({ kind: 'LOADING' });
    this.lists.push(
      this.api.closedCycles().subscribe({
        next: ({ items }) =>
          this.cycles.set({
            kind: 'READY',
            items: items.filter((cycle) => cycle.resultsComputedAt !== null),
          }),
        error: (error: unknown) =>
          this.cycles.set({
            kind: 'FAILED',
            message: messageFor(error, 'PREVIEW'),
          }),
      }),
    );
  }

  /** The people with a report in a run. */
  readRatees(cycleId: CycleId): void {
    this.ratees.set({ kind: 'LOADING' });
    this.lists.push(
      this.api.ratees(cycleId).subscribe({
        next: ({ items }) => this.ratees.set({ kind: 'READY', items }),
        error: (error: unknown) =>
          this.ratees.set({
            kind: 'FAILED',
            message: messageFor(error, 'PREVIEW'),
          }),
      }),
    );
  }
}
