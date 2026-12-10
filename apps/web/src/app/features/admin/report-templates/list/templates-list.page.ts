import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  REEL_REPORT_TEMPLATE_ID,
  type Page,
  type ReportTemplateDetail,
  type ReportTemplateSummary,
} from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import {
  EmptyStateComponent,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SearchFieldComponent,
  TableFootComponent,
} from '../../../../shared/ui';
import { ReportTemplatesApi } from '../data/report-templates.api';
import { type TemplateMessage, messageFor } from '../template-messages';
import { TEMPLATES, cyclesWords, versionWords } from '../words';
import { CreateTemplateDialogComponent } from './create-template-dialog.component';

type ListState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'READY'; readonly page: Page<ReportTemplateSummary> }
  | { readonly kind: 'FAILED'; readonly message: TemplateMessage };

const SEARCH_PAUSE_MS = 250;
const PLACEHOLDERS = [1, 2, 3];

/**
 * The list of report templates: for each, its name, the
 * survey it is for, its latest version, whether a draft is in progress and how many
 * cycles are bound to it. The standard report is marked read only. It shows exactly
 * one of loading, the templates, that there are none, that none match, and that they
 * could not be read.
 */
@Component({
  selector: 'app-templates-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    SearchFieldComponent,
    TableFootComponent,
    CreateTemplateDialogComponent,
  ],
  templateUrl: './templates-list.page.html',
  styleUrl: './templates-list.page.scss',
})
export class TemplatesListPage {
  private readonly api = inject(ReportTemplatesApi);
  private readonly router = inject(Router);

  protected readonly words = TEMPLATES;
  protected readonly placeholders = PLACEHOLDERS;
  protected readonly versionWords = versionWords;
  protected readonly cyclesWords = cyclesWords;
  protected readonly state = signal<ListState>({ kind: 'LOADING' });
  protected readonly query = signal('');
  protected readonly creating = signal(false);

  private asked = DEFAULT_PAGE;
  private reading: Subscription | null = null;
  private pause: ReturnType<typeof setTimeout> | undefined;

  protected readonly page = computed(() => {
    const state = this.state();
    return state.kind === 'READY' ? state.page : null;
  });
  protected readonly failure = computed(() => {
    const state = this.state();
    return state.kind === 'FAILED' ? state.message : null;
  });
  protected readonly empty = computed(
    () => this.query().trim() === '' && this.page()?.total === 0,
  );
  protected readonly noMatch = computed(
    () => this.query().trim() !== '' && this.page()?.total === 0,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.reading?.unsubscribe();
      clearTimeout(this.pause);
    });
    this.read();
  }

  protected read(page = this.asked): void {
    this.reading?.unsubscribe();
    this.asked = page;
    this.state.set({ kind: 'LOADING' });
    const search = this.query().trim();
    this.reading = this.api
      .list({
        page,
        pageSize: DEFAULT_PAGE_SIZE,
        ...(search ? { search } : {}),
      })
      .subscribe({
        next: (answer) => this.state.set({ kind: 'READY', page: answer }),
        error: (error: unknown) =>
          this.state.set({
            kind: 'FAILED',
            message: messageFor(error, 'LIST'),
          }),
      });
  }

  protected search(words: string): void {
    this.query.set(words);
    clearTimeout(this.pause);
    this.pause = setTimeout(
      () => this.read(DEFAULT_PAGE),
      words.trim() ? SEARCH_PAUSE_MS : 0,
    );
  }

  protected opened(detail: ReportTemplateDetail): void {
    void this.router.navigate(['/admin/report-templates', detail.id]);
  }

  /** The two templates that come with Orbit open read only: the standard report and the Reel. */
  protected readOnly(template: ReportTemplateSummary): boolean {
    return template.isStandard || template.id === REEL_REPORT_TEMPLATE_ID;
  }

  protected scopeOf(template: ReportTemplateSummary): string {
    return template.survey?.title ?? TEMPLATES.forEverySurvey;
  }
}
