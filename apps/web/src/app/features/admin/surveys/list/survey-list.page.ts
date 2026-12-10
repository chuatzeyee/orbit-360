import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  type SurveyListPage as SurveyListAnswer,
  type SurveyListRequest,
  type SurveyStatus,
  type SurveySummary,
} from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import {
  AppDatePipe,
  AvatarComponent,
  EmptyStateComponent,
  IconComponent,
  PAGE_HEADER,
  SearchFieldComponent,
  StatusComponent,
  TableFootComponent,
} from '../../../../shared/ui';
import { LoadStateComponent } from '../interim/load-state.component';
import { DRAFT_IN_PROGRESS, SURVEY_STATUS } from '../interim/survey-labels';
import { type SurveyMessage, messageFor } from '../interim/survey-messages';
import { actionsFor, ledeOf } from '../survey-actions';
import { SurveyApi } from '../survey-api.service';

type ListState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'READY'; readonly page: SurveyListAnswer }
  | { readonly kind: 'FAILED'; readonly message: SurveyMessage };

/** The filter chips: every survey not archived, or those in one state. */
type Filter = 'ALL' | SurveyStatus;

interface Chip {
  readonly id: Filter;
  readonly word: string;
  /** The figure on the chip, where the list's own answer gives it; otherwise none. */
  readonly count: number | null;
}

const LOADING: ListState = { kind: 'LOADING' };
const PLACEHOLDER_CARDS = [1, 2, 3, 4];
/** How long typing rests before the search is sent. */
const SEARCH_PAUSE_MS = 250;

const counted = (count: number, one: string): string =>
  `${count} ${one}${count === 1 ? '' : 's'}`;

/**
 * The survey list. The header
 * carries the area's iris tile, the line that counts what the list holds and the one
 * main action; filter chips (All, Draft, Published, Archived) and a title search narrow
 * the list on the server; each survey is a card whose title opens it, with its state,
 * version, size and who last changed it as chips. The list is paged by the server, 20 to
 * a page, most recently changed first.
 *
 * It shows exactly one of loading, the surveys, that there are none, that none match,
 * and that they could not be read; "there are none" is said only from an unfiltered
 * answer that holds none. A card offers nothing that rule does not
 * allow: publishing is not here at all.
 */
@Component({
  selector: 'app-survey-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    AppDatePipe,
    AvatarComponent,
    EmptyStateComponent,
    IconComponent,
    SearchFieldComponent,
    StatusComponent,
    TableFootComponent,
    LoadStateComponent,
  ],
  templateUrl: './survey-list.page.html',
  styleUrl: './survey-list.page.scss',
})
export class SurveyListPage {
  private readonly api = inject(SurveyApi);

  protected readonly status = SURVEY_STATUS;
  protected readonly draftInProgress = DRAFT_IN_PROGRESS;
  protected readonly placeholders = PLACEHOLDER_CARDS;
  protected readonly newSurvey = ['/admin/surveys', 'new', 'details'];

  /** The request, the page it was answered with, and whether it is still being read. */
  protected readonly state = signal<ListState>(LOADING);
  protected readonly filter = signal<Filter>('ALL');
  protected readonly query = signal('');
  /** The figures of the last answer for every survey not archived: what the chips count. */
  private readonly whole = signal<{ total: number; drafts: number } | null>(
    null,
  );
  private asked = DEFAULT_PAGE;
  private reading: Subscription | null = null;
  private pause: ReturnType<typeof setTimeout> | undefined;

  protected readonly page = computed(() => {
    const state = this.state();
    return state.kind === 'READY' ? state.page : null;
  });
  protected readonly narrowed = computed(
    () => this.filter() !== 'ALL' || this.query().trim() !== '',
  );
  /** There are no surveys: said only from an unfiltered answer that holds none. */
  protected readonly empty = computed(
    () => !this.narrowed() && this.page()?.total === 0,
  );
  /** Surveys there are, but none that match the chip or the search. */
  protected readonly noMatch = computed(
    () => this.narrowed() && this.page()?.total === 0,
  );
  protected readonly lede = computed(() => {
    const whole = this.whole();
    return whole ? ledeOf(whole.total, whole.drafts) : '';
  });
  protected readonly chips = computed<readonly Chip[]>(() => {
    const whole = this.whole();
    return [
      { id: 'ALL', word: 'All', count: whole?.total ?? null },
      { id: 'DRAFT', word: 'Draft', count: whole?.drafts ?? null },
      {
        id: 'PUBLISHED',
        word: 'Published',
        count: whole ? whole.total - whole.drafts : null,
      },
      { id: 'ARCHIVED', word: 'Archived', count: null },
    ];
  });
  protected readonly noMatchDetail = computed(() => {
    const query = this.query().trim();
    const chip = this.chips().find(({ id }) => id === this.filter());
    const kind =
      this.filter() === 'ALL' ? '' : `${chip?.word.toLowerCase()} `;
    return query
      ? `No ${kind}surveys match “${query}”.`
      : `No ${kind}surveys.`;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.reading?.unsubscribe();
      clearTimeout(this.pause);
    });
    this.read();
  }

  /** Reads a page of the list; with no page named, the one last asked for, again. */
  protected read(page = this.asked): void {
    this.reading?.unsubscribe();
    this.asked = page;
    this.state.set(LOADING);
    const request = this.requestFor(page);
    this.reading = this.api.list(request).subscribe({
      next: (answer) => {
        if (request.status === undefined && request.search === undefined) {
          this.whole.set({ total: answer.total, drafts: answer.draftTotal });
        }
        this.state.set({ kind: 'READY', page: answer });
      },
      error: (error: unknown) =>
        this.state.set({
          kind: 'FAILED',
          message: messageFor(error, 'LIST', null),
        }),
    });
  }

  protected choose(filter: Filter): void {
    if (filter === this.filter()) return;
    this.filter.set(filter);
    this.read(DEFAULT_PAGE);
  }

  /** Typing narrows the list once it rests; clearing the field reads at once. */
  protected search(words: string): void {
    this.query.set(words);
    clearTimeout(this.pause);
    if (words.trim() === '') {
      this.read(DEFAULT_PAGE);
      return;
    }
    this.pause = setTimeout(() => this.read(DEFAULT_PAGE), SEARCH_PAUSE_MS);
  }

  protected clearFilters(): void {
    clearTimeout(this.pause);
    this.filter.set('ALL');
    this.query.set('');
    this.read(DEFAULT_PAGE);
  }

  /** A survey with a draft opens in the wizard; one with none opens read-only. */
  protected placeOf(survey: SurveySummary): string {
    return actionsFor(survey.status, survey.hasDraft).edit
      ? 'details'
      : 'overview';
  }

  protected sections(survey: SurveySummary): string {
    return counted(survey.sectionCount, 'section');
  }

  protected questions(survey: SurveySummary): string {
    return counted(survey.questionCount, 'question');
  }

  private requestFor(page: number): SurveyListRequest {
    const filter = this.filter();
    const search = this.query().trim();
    return {
      page,
      pageSize: DEFAULT_PAGE_SIZE,
      ...(filter === 'ALL' ? {} : { status: filter }),
      ...(search ? { search } : {}),
    };
  }
}
