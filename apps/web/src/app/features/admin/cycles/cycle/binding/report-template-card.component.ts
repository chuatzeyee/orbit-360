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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { can } from '../../../../../core/backend/capabilities';
import type {
  CycleDetail,
  CycleReportTemplateBinding,
} from '@orbit360/contract';
import {
  IconComponent,
  SkeletonComponent,
  uniqueName,
} from '../../../../../shared/ui';
import type { Notice } from '../../cycle-messages';
import { FailedComponent, NoticeComponent } from '../../cycle-states.component';
import { noticeOf } from './binding-refusal';
import { BINDING } from './binding-words';
import { CycleBindingApi } from './cycle-binding.api';
import {
  type BindingGone,
  ChangeTemplateDialogComponent,
} from './change-template-dialog.component';

type BindingState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'FAILED'; readonly notice: Notice }
  | { readonly kind: 'READY'; readonly binding: CycleReportTemplateBinding };

/**
 * The report template on a cycle's page: the template
 * and version the cycle is bound to, and the control to change it. In the
 * demonstration the freeze is lifted, so the control is offered whether or not
 * results are released and `frozenAt` is not shown. In a workspace of the
 * platform the database fixes the template when the cycle starts: the control
 * is then not offered, and the card says so. A change recomputes nothing: on a cycle whose results exist the
 * card then says they keep the template they were built with until an administrator
 * computes again on the results page, and links to it. The binding is read again
 * whenever the page's cycle changes.
 */
@Component({
  selector: 'app-report-template-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ChangeTemplateDialogComponent,
    FailedComponent,
    IconComponent,
    NoticeComponent,
    RouterLink,
    SkeletonComponent,
  ],
  templateUrl: './report-template-card.component.html',
  styleUrl: './report-template-card.component.scss',
})
export class ReportTemplateCardComponent {
  private readonly api = inject(CycleBindingApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly cycle = input.required<CycleDetail>();

  protected readonly words = BINDING;
  protected readonly headingId = uniqueName('cycle-template');
  protected readonly state = signal<BindingState>({ kind: 'LOADING' });
  protected readonly notice = signal<Notice | null>(null);
  protected readonly asking = signal(false);
  protected readonly justChanged = signal(false);
  protected readonly binding = computed(() => {
    const state = this.state();
    return state.kind === 'READY' ? state.binding : null;
  });
  /** Where the backend fixes the template at the start, and this cycle has started. */
  protected readonly fixed = computed(
    () =>
      !can('templateChangeAfterStart') && this.binding()?.frozenAt != null,
  );
  protected readonly stateLine = computed(() => {
    if (can('templateChangeAfterStart')) {
      return this.words.canChange;
    }
    return this.fixed() ? this.words.fixed : this.words.canChangeUntilStart;
  });
  /** After a change on a cycle whose results exist: they are built on the old template until computed again. */
  protected readonly keptUntilRecomputed = computed(
    () => this.justChanged() && this.cycle().resultsComputedAt !== null,
  );

  constructor() {
    effect(() => {
      const cycle = this.cycle();
      untracked(() => this.read(cycle));
    });
  }

  protected read(cycle: CycleDetail = this.cycle()): void {
    if (this.state().kind !== 'READY') this.state.set({ kind: 'LOADING' });
    this.api
      .read(cycle.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (binding) => this.state.set({ kind: 'READY', binding }),
        error: (failure: unknown) =>
          this.state.set({
            kind: 'FAILED',
            notice: noticeOf(failure, this.words.loadFailed),
          }),
      });
  }

  protected changed(binding: CycleReportTemplateBinding): void {
    this.state.set({ kind: 'READY', binding });
    this.justChanged.set(true);
    this.notice.set({
      title: this.words.changed(binding.templateName, binding.versionNumber),
      next: this.words.changedNext,
      tone: 'information',
    });
  }

  protected gone(why: BindingGone): void {
    const words = why === 'FROZEN' ? this.words.frozen : this.words.stale;
    this.justChanged.set(false);
    this.notice.set({ ...words, tone: 'failure' });
    this.read();
  }

  protected opened(): void {
    this.justChanged.set(false);
    this.notice.set(null);
    this.asking.set(true);
  }
}
