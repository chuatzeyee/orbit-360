import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  ASSIGNMENT_STATUSES,
  type AssignmentGenerationResult,
  type AssignmentStatus,
  type CycleAssignmentSummary,
  type CycleDetail,
  type RaterGroupType,
} from '@orbit360/contract';
import { EMPTY } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  AvatarComponent,
  BusyDirective,
  DialogComponent,
  EmptyStateComponent,
  GroupChipComponent,
  GROUP_ICON,
  IconComponent,
  type IconName,
  SearchFieldComponent,
  StatusComponent,
  TableFootComponent,
  TooltipDirective,
} from '../../../../shared/ui';
import { PagedList } from '../../../../shared/ui/list/paged-list';
import {
  ASSIGNMENT_STATUS_KIND,
  ASSIGNMENT_STATUS_WORD,
  RATER_GROUP_MARK,
  RATER_GROUP_WORD,
} from '../cycle-labels';
import { type Notice, explain, leavesCycleStale } from '../cycle-messages';
import { FailedComponent, NoticeComponent } from '../cycle-states.component';
import { ASSIGNMENTS, COMMON } from '../cycle-words';
import { CycleStore } from '../cycle.store';
import { CycleHeadComponent } from '../cycle/cycle-head.component';
import { CYCLES_PATH } from '../cycle/cycle-sections';
import { CyclesApi } from '../cycles.api';
import { AddAssignmentDialogComponent } from './add-assignment-dialog.component';
import { type AssignmentQuery, BY_PAGE_AND_FILTERS, isNarrowed } from './assignment-query';
import { GenerationResultComponent } from './generation-result.component';

/** How long typing rests before the list is asked again. */
const TYPING_PAUSE_MS = 300;

/**
 * A reviewer's rows that share a review session, drawn together where the first of
 * them stands. While no assignment is in a review session the order is the
 * server's, untouched.
 */
export function drawnTogether(
  rows: readonly CycleAssignmentSummary[],
): readonly CycleAssignmentSummary[] {
  const placed = new Set<string>();
  return rows.flatMap((row) => {
    const session = row.reviewSessionId;
    if (session === null) {
      return [row];
    }
    if (placed.has(session)) {
      return [];
    }
    placed.add(session);
    return rows.filter((other) => other.reviewSessionId === session);
  });
}

/**
 * The assignments of a cycle: who gives feedback on whom, in which rater
 * group, and how far it has got, by names and never by identifier. While the cycle is
 * a draft they are generated from the reviewees and the reporting line, added one at a
 * time and removed behind a dialog; in any other state the page has no control that
 * changes them and says why. It shows exactly one of loading, rows, the empty state
 * and the failed state.
 */
@Component({
  selector: 'app-cycle-assignments-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AddAssignmentDialogComponent,
    AvatarComponent,
    BusyDirective,
    CycleHeadComponent,
    DialogComponent,
    EmptyStateComponent,
    FailedComponent,
    GenerationResultComponent,
    GroupChipComponent,
    IconComponent,
    NoticeComponent,
    SearchFieldComponent,
    StatusComponent,
    TableFootComponent,
    TooltipDirective,
  ],
  templateUrl: './cycle-assignments.page.html',
  styleUrl: './cycle-assignments.page.scss',
})
export class CycleAssignmentsPage {
  private readonly api = inject(CyclesApi);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly store = inject(CycleStore);

  protected readonly words = ASSIGNMENTS;
  protected readonly common = COMMON;
  protected readonly label = RATER_GROUP_WORD;
  protected readonly status = ASSIGNMENT_STATUS_WORD;
  protected readonly kind = ASSIGNMENT_STATUS_KIND;
  protected readonly mark = RATER_GROUP_MARK;
  protected readonly placeholders = [1, 2, 3, 4, 5];
  protected readonly statuses = ASSIGNMENT_STATUSES;
  protected readonly glyph = GROUP_ICON;
  protected readonly statusIcon: Readonly<Record<AssignmentStatus, IconName>> = {
    PENDING: 'not-started',
    IN_PROGRESS: 'in-progress',
    SUBMITTED: 'submitted',
  };
  /** The words in the search field, sent once typing rests. */
  protected readonly term = signal('');

  protected readonly adding = signal(false);
  protected readonly generating = signal(false);
  /** What the last generation did: it stays on the page. */
  protected readonly generation = signal<AssignmentGenerationResult | null>(
    null,
  );
  /** What the last addition or removal did, said beside the controls. */
  protected readonly result = signal('');
  protected readonly notice = signal<Notice | null>(null);
  /** The assignment whose removal is being confirmed. */
  protected readonly removing = signal<CycleAssignmentSummary | null>(null);
  protected readonly removeBusy = signal(false);
  protected readonly removeNotice = signal<Notice | null>(null);
  /** A row that has just been removed and its place in the list, until focus has moved on. */
  private readonly gone = signal<{
    readonly id: string;
    readonly at: number;
  } | null>(null);

  protected readonly list = new PagedList<CycleAssignmentSummary, AssignmentQuery>({
    ...BY_PAGE_AND_FILTERS,
    read: (query) => {
      const cycle = this.store.cycle();
      return cycle ? this.api.assignments(cycle.id, query) : EMPTY;
    },
  });

  protected readonly rows = computed(() => drawnTogether(this.list.items()));
  protected readonly loading = computed(() => this.list.status() === 'loading');
  /** A filter narrows the list: an empty answer is "no match", and the filters stay. */
  protected readonly narrowed = computed(() => isNarrowed(this.list.query()));
  protected readonly failure = computed(() =>
    explain(this.list.failure(), this.words.failed),
  );

  constructor() {
    this.term.set(this.list.query().search ?? '');
    let timer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const term = this.term().trim();
      untracked(() => {
        clearTimeout(timer);
        if (term === (this.list.query().search ?? '')) {
          return;
        }
        timer = setTimeout(
          () => this.list.show({ search: term || undefined }),
          TYPING_PAUSE_MS,
        );
      });
    });
    this.destroyRef.onDestroy(() => clearTimeout(timer));
    // Once the list has been read again without the removed row, focus goes to the row
    // that took its place, or to the page's heading when none is left.
    effect(() => {
      const gone = this.gone();
      const rows = this.rows();
      if (gone === null || rows.some((row) => row.id === gone.id)) {
        return;
      }
      untracked(() => this.gone.set(null));
      afterNextRender(() => this.focusAt(gone.at), { injector: this.injector });
    });
  }

  protected chooseGroup(raterGroupType: RaterGroupType | null): void {
    this.list.show({ raterGroupType: raterGroupType ?? undefined });
  }

  protected chooseStatus(status: AssignmentStatus | null): void {
    this.list.show({ status: status ?? undefined });
  }

  /** Every filter off: the whole list again. */
  protected clearFilters(): void {
    this.term.set('');
    this.list.show({ search: undefined, raterGroupType: undefined, status: undefined });
  }

  /** Asks before removing: the dialog says whose feedback on whom goes. */
  protected ask(assignment: CycleAssignmentSummary): void {
    this.removeNotice.set(null);
    this.removing.set(assignment);
  }

  /** The dialog was closed by its way back or by Escape: nothing is removed. */
  protected shown(open: boolean): void {
    if (!open) {
      this.removing.set(null);
    }
  }

  protected reviewees(cycle: CycleDetail): readonly string[] {
    return [CYCLES_PATH, cycle.id, 'reviewees'];
  }

  /** Whether a row is about the same reviewee as the row above: its name is quietened. */
  protected sameRatee(index: number): boolean {
    const rows = this.rows();
    return index > 0 && rows[index - 1]?.ratee.id === rows[index]?.ratee.id;
  }

  /** What the columns a phone hides said, as sentences under the name. */
  protected sub(row: CycleAssignmentSummary): string {
    return `${this.label[row.raterGroupType]}, ${this.status[row.status].word}`;
  }

  protected generate(cycle: CycleDetail): void {
    if (this.generating()) {
      return;
    }
    this.generating.set(true);
    this.notice.set(null);
    this.result.set('');
    this.api
      .generateAssignments(cycle.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (generation) => {
          this.generating.set(false);
          this.generation.set(generation);
          this.changed();
        },
        error: (failure: unknown) => {
          this.generating.set(false);
          this.notice.set(explain(failure, this.words.generateFailed));
          this.store.refused(failure);
        },
      });
  }

  protected added(assignment: CycleAssignmentSummary): void {
    this.notice.set(null);
    this.result.set(this.words.added(assignment));
    this.changed();
  }

  protected remove(cycle: CycleDetail): void {
    const assignment = this.removing();
    if (!assignment || this.removeBusy()) {
      return;
    }
    this.removeBusy.set(true);
    this.removeNotice.set(null);
    this.api
      .removeAssignment(cycle.id, assignment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.removed(assignment, this.words.removed(assignment)),
        error: (failure: unknown) => this.notRemoved(failure, assignment),
      });
  }

  private notRemoved(
    failure: unknown,
    assignment: CycleAssignmentSummary,
  ): void {
    this.removeBusy.set(false);
    if (failure instanceof ApiFailure && failure.code === 'NOT_FOUND') {
      // A colleague removed it first: the list is read again and says so.
      this.removed(assignment, this.words.alreadyRemoved);
      return;
    }
    const notice = explain(failure, this.words.removeFailed);
    if (leavesCycleStale(failure)) {
      // The cycle is no longer a draft: the dialog's premise has gone.
      this.removing.set(null);
      this.notice.set(notice);
      this.store.refused(failure);
      return;
    }
    this.removeNotice.set(notice);
  }

  private removed(assignment: CycleAssignmentSummary, said: string): void {
    const at = this.rows().findIndex((row) => row.id === assignment.id);
    this.removeBusy.set(false);
    this.removing.set(null);
    this.notice.set(null);
    this.result.set(said);
    this.gone.set({ id: assignment.id, at: Math.max(0, at) });
    this.changed();
  }

  /** The assignments have changed: the list is read again, and the cycle's counts with it. */
  private changed(): void {
    this.list.refresh();
    this.store.reload();
  }

  private focusAt(index: number): void {
    const actions = this.host.querySelectorAll<HTMLElement>('tbody button');
    const next = actions[Math.min(index, actions.length - 1)];
    if (next) {
      next.focus();
      return;
    }
    const heading = this.host.querySelector<HTMLElement>('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }
}
