import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { CycleAssistComponent } from '../assist/cycle-assist.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import type {
  CycleCompletionSummary,
  CycleDetail,
  CycleId,
  CycleReadiness,
} from '@orbit360/contract';
import { type Observable, Subject, catchError, map, of, switchMap } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  AppDatePipe,
  BusyDirective,
  DialogComponent,
  GroupChipComponent,
  IconComponent,
  type IconName,
  LifecycleComponent,
  ProgressRingComponent,
  SkeletonComponent,
  UnavailableDirective,
  uniqueName,
} from '../../../../shared/ui';
import { type CycleAction, actionsFor } from '../cycle-actions';
import { RATER_GROUP_MARK, RATER_GROUP_WORD } from '../cycle-labels';
import { type Notice, explain, leavesCycleStale } from '../cycle-messages';
import { FailedComponent, NoticeComponent } from '../cycle-states.component';
import {
  ACTIVATE,
  CLOSE,
  COMPLETION,
  FORM,
  OVERVIEW,
  READINESS,
  RESULTS,
  overviewLede,
  resultsStanding,
  surveyOf,
} from '../cycle-words';
import { CycleStore } from '../cycle.store';
import { CyclesApi } from '../cycles.api';
import { ActivateDialogComponent } from './activate-dialog.component';
import { ReportTemplateCardComponent } from './binding/report-template-card.component';
import { CloseDialogComponent } from './close-dialog.component';
import { CompletionSummaryComponent } from './completion-summary.component';
import { archivedNote, lifecycleOf } from './cycle-glance';
import { CycleHeadComponent } from './cycle-head.component';
import { CYCLES_PATH } from './cycle-sections';
import {
  ReadinessPanelComponent,
  type ReadinessState,
  confirmedGroups,
  groupKey,
} from './readiness-panel.component';

type CompletionState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'FAILED'; readonly failure: unknown }
  | { readonly kind: 'READY'; readonly completion: CycleCompletionSummary };

/** The three dialogs of this page; at most one is open. */
type Asking = 'ACTIVATE' | 'CLOSE' | 'RELEASE_RESULTS';

/**
 * The overview of one cycle: what it is, where it stands and what to do
 * next. It opens with the cycle's name and a sentence built from what the server sent.
 * A draft shows its set-up and its readiness; an active or closed cycle its completion
 * figures; a closed one where its results stand and whether they are released. Only
 * the actions the cycle's state allows are drawn, each behind a dialog
 * that states its consequence, and a refusal leaves the page showing the cycle as the
 * server last reported it.
 */
@Component({
  selector: 'app-cycle-overview-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CycleAssistComponent,
    NgTemplateOutlet,
    RouterLink,
    ActivateDialogComponent,
    AppDatePipe,
    BusyDirective,
    CloseDialogComponent,
    CompletionSummaryComponent,
    CycleHeadComponent,
    DialogComponent,
    FailedComponent,
    GroupChipComponent,
    IconComponent,
    LifecycleComponent,
    NoticeComponent,
    ProgressRingComponent,
    ReadinessPanelComponent,
    ReportTemplateCardComponent,
    SkeletonComponent,
    UnavailableDirective,
  ],
  templateUrl: './cycle-overview.page.html',
  styleUrl: './cycle-overview.page.scss',
})
export class CycleOverviewPage {
  private readonly api = inject(CyclesApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly store = inject(CycleStore);

  protected readonly words = OVERVIEW;
  protected readonly activate = ACTIVATE;
  protected readonly close = CLOSE;
  protected readonly results = RESULTS;
  protected readonly readinessWords = READINESS;
  protected readonly completionWords = COMPLETION;
  protected readonly form = FORM;
  protected readonly label = RATER_GROUP_WORD;
  protected readonly mark = RATER_GROUP_MARK;
  protected readonly survey = surveyOf;
  protected readonly ids = {
    readiness: uniqueName('cycle-readiness'),
    completion: uniqueName('cycle-completion'),
    results: uniqueName('cycle-results'),
    details: uniqueName('cycle-details'),
    history: uniqueName('cycle-history'),
  };

  private readonly checks = new Subject<CycleId>();
  private readonly counts = new Subject<CycleId>();

  protected readonly readiness = signal<ReadinessState>({ kind: 'CHECKING' });
  /** The groups that can never be shown which the administrator has ticked. */
  protected readonly confirmed = signal<readonly string[]>([]);
  protected readonly appeared = signal(false);
  protected readonly completion = signal<CompletionState>({ kind: 'LOADING' });
  /** The figures the closing dialog states, read when it was asked for. */
  protected readonly atClosing = signal<CycleCompletionSummary | null>(null);
  protected readonly asking = signal<Asking | null>(null);
  protected readonly busy = signal(false);
  protected readonly reading = signal(false);
  /** What a refused action says beside its control. */
  protected readonly notice = signal<Notice | null>(null);
  /** What a refused action says inside its dialog, which stays open. */
  protected readonly inDialog = signal<Notice | null>(null);
  /** What is missing, said once more when the unavailable button is pressed. */
  protected readonly said = signal('');

  protected readonly stages = computed(() => {
    const cycle = this.store.cycle();
    return cycle ? lifecycleOf(cycle) : [];
  });
  protected readonly archived = computed(() => {
    const cycle = this.store.cycle();
    return cycle ? archivedNote(cycle) : '';
  });
  /** Every reviewee has an assignment: the second set-up step is done. */
  protected readonly assignmentsOk = computed(() => {
    const cycle = this.store.cycle();
    return (
      !!cycle &&
      cycle.assignmentCount > 0 &&
      cycle.rateesWithoutAssignmentsCount === 0
    );
  });
  /** The set-up steps done, of three: reviewees, assignments, the check. */
  protected readonly readyCount = computed(() => {
    const cycle = this.store.cycle();
    if (!cycle) {
      return 0;
    }
    return [
      cycle.rateeCount > 0,
      this.assignmentsOk(),
      this.missing() === '',
    ].filter(Boolean).length;
  });
  protected readonly readyShare = computed(() => (this.readyCount() / 3) * 100);

  protected readonly lede = computed(() => {
    const cycle = this.store.cycle();
    return cycle ? overviewLede(cycle) : '';
  });
  private readonly actions = computed((): readonly CycleAction[] => {
    const cycle = this.store.cycle();
    return cycle ? actionsFor(cycle) : [];
  });
  protected readonly checked = computed(() => {
    const state = this.readiness();
    return state.kind === 'READY' ? state.readiness : null;
  });
  /** The groups ticked that the check still lists. */
  protected readonly confirmedNow = computed(() => {
    const readiness = this.checked();
    return readiness ? confirmedGroups(readiness, this.confirmed()) : [];
  });
  /** Why "Activate cycle" is not available; empty when it is. */
  protected readonly missing = computed(() => {
    const state = this.readiness();
    const words = this.activate.missing;
    if (state.kind !== 'READY') {
      return state.kind === 'CHECKING' ? words.checking : words.unchecked;
    }
    if (!state.readiness.canActivate) {
      return words.blocked;
    }
    const unticked =
      state.readiness.smallGroups.length - this.confirmedNow().length;
    return unticked > 0 ? words.unconfirmed(unticked) : '';
  });
  /** How the readiness check's row stands: its tile's colour and glyph. */
  protected readonly checkMark = computed(
    (): { readonly tone: string; readonly icon: IconName } => {
      const state = this.readiness();
      if (this.missing() === '') {
        return { tone: 't-emerald', icon: 'check' };
      }
      if (state.kind === 'READY' && !state.readiness.canActivate) {
        return { tone: 't-rose', icon: 'failed' };
      }
      return state.kind === 'READY'
        ? { tone: 't-amber', icon: 'warning' }
        : { tone: 't-slate', icon: 'anonymity' };
    },
  );
  protected readonly figures = computed(() => {
    const state = this.completion();
    return state.kind === 'READY' ? state.completion : null;
  });
  protected readonly completionFailure = computed(() => {
    const state = this.completion();
    return state.kind === 'FAILED'
      ? explain(state.failure, this.completionWords.failed)
      : null;
  });
  protected readonly standing = computed(() => {
    const cycle = this.store.cycle();
    return cycle ? resultsStanding(cycle) : 'NOT_COMPUTED';
  });
  /** Whether the results are released, by whom and when. */
  protected readonly release = computed(() => {
    const cycle = this.store.cycle();
    const by = cycle?.resultsReleaseChangedBy;
    const at = cycle?.resultsReleaseChangedAt;
    if (!cycle || !by || !at) {
      return this.results.notReleased;
    }
    return cycle.resultsReleased
      ? this.results.released(by, at)
      : this.results.withdrawn(by, at);
  });

  constructor() {
    this.checks
      .pipe(
        switchMap((cycleId) =>
          this.api.readiness(cycleId).pipe(
            map((readiness): ReadinessState => ({ kind: 'READY', readiness })),
            catchError((failure: unknown) =>
              of<ReadinessState>({ kind: 'FAILED', failure }),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.readiness.set(state));
    this.counts
      .pipe(
        switchMap((cycleId) =>
          this.api.completion(cycleId).pipe(
            map(
              (completion): CompletionState => ({ kind: 'READY', completion }),
            ),
            catchError((failure: unknown) =>
              of<CompletionState>({ kind: 'FAILED', failure }),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.completion.set(state));
    // Whenever the cycle is read or changed, what follows from it is read again: the
    // readiness of a draft, the completion figures of any other cycle.
    effect(() => {
      const cycle = this.store.cycle();
      if (cycle) {
        untracked(() =>
          cycle.status === 'DRAFT'
            ? this.check(cycle.id)
            : this.readCompletion(cycle.id),
        );
      }
    });
  }

  protected can(action: CycleAction): boolean {
    return this.actions().includes(action);
  }

  protected to(cycle: CycleDetail, section: string): readonly string[] {
    return [CYCLES_PATH, cycle.id, section];
  }

  protected check(cycleId: CycleId): void {
    if (this.readiness().kind !== 'READY') {
      this.readiness.set({ kind: 'CHECKING' });
    }
    this.checks.next(cycleId);
  }

  protected readCompletion(cycleId: CycleId): void {
    if (this.completion().kind !== 'READY') {
      this.completion.set({ kind: 'LOADING' });
    }
    this.counts.next(cycleId);
  }

  /** A dialog was closed by its way back or by Escape: nothing is done. */
  protected shown(open: boolean): void {
    if (!open) {
      this.asking.set(null);
      this.inDialog.set(null);
    }
  }

  protected activateNow(cycle: CycleDetail): void {
    const readiness = this.checked();
    if (!readiness) {
      return;
    }
    const request = {
      confirmedSmallGroups: confirmedGroups(readiness, this.confirmed()),
    };
    this.act(this.api.activate(cycle.id, request), 'ACTIVATE', (failure) =>
      this.notActivated(failure, readiness),
    );
  }

  /** Reads the figures the dialog states, then asks. */
  protected askToClose(cycle: CycleDetail): void {
    if (this.reading()) {
      return;
    }
    this.reading.set(true);
    this.notice.set(null);
    this.api
      .completion(cycle.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (completion) => {
          this.reading.set(false);
          this.atClosing.set(completion);
          this.asking.set('CLOSE');
        },
        error: (failure: unknown) => {
          this.reading.set(false);
          this.notice.set(explain(failure, this.close.figuresFailed));
          this.store.refused(failure);
        },
      });
  }

  protected closeNow(cycle: CycleDetail): void {
    this.act(this.api.close(cycle.id), 'CLOSE');
  }

  protected releaseNow(cycle: CycleDetail): void {
    this.act(this.api.releaseResults(cycle.id), 'RELEASE_RESULTS');
  }

  /**
   * Sends a confirmed change of state. Its answer is the cycle as it now stands. A
   * refusal which means the dialog's premise has gone closes the dialog, reads the
   * cycle again and is said on the page; any other is said inside the dialog.
   */
  private act(
    request: Observable<CycleDetail>,
    action: Asking,
    particular: (failure: unknown) => boolean = () => false,
  ): void {
    if (this.busy()) {
      return;
    }
    const general = {
      ACTIVATE: this.activate.failed,
      CLOSE: this.close.failed,
      RELEASE_RESULTS: this.results.releaseFailed,
    }[action];
    this.busy.set(true);
    this.inDialog.set(null);
    this.notice.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (cycle) => {
        this.busy.set(false);
        this.asking.set(null);
        this.store.apply(cycle);
      },
      error: (failure: unknown) => {
        const notice = explain(failure, general, { action });
        this.busy.set(false);
        if (particular(failure) || leavesCycleStale(failure)) {
          this.asking.set(null);
          this.notice.set(notice);
          this.store.refused(failure);
          return;
        }
        this.inDialog.set(notice);
      },
    });
  }

  /** The two refusals of activation that refill the readiness panel from their details. */
  private notActivated(failure: unknown, shown: CycleReadiness): boolean {
    if (!(failure instanceof ApiFailure)) {
      return false;
    }
    const notReady = failure.detailsFor('CYCLE_NOT_READY')?.readiness;
    if (notReady) {
      this.readiness.set({ kind: 'READY', readiness: notReady });
      return true;
    }
    const found = failure.detailsFor(
      'CYCLE_SMALL_GROUPS_NOT_CONFIRMED',
    )?.smallGroups;
    if (!found) {
      return false;
    }
    // The groups found now are added to those shown, unticked.
    const listed = shown.smallGroups.map(groupKey);
    const added = found.filter((group) => !listed.includes(groupKey(group)));
    this.readiness.set({
      kind: 'READY',
      readiness: { ...shown, smallGroups: [...shown.smallGroups, ...added] },
    });
    this.appeared.set(true);
    return true;
  }
}
