import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  MAX_PAGE_SIZE,
  type ConfirmationNeededDetails,
  type CycleDetail,
  type CycleReportTemplateBinding,
  type DefinitionProblem,
  type ReportTemplateId,
  type ReportTemplateSummary,
  type ReportTemplateVersionId,
  type ReportTemplateVersionSummary,
} from '@orbit360/contract';
import { forkJoin } from 'rxjs';
import {
  DialogComponent,
  FIELD,
  IconComponent,
  uniqueName,
} from '../../../../../shared/ui';
import { ReportTemplatesApi } from '../../../report-templates/data/report-templates.api';
import type { Notice } from '../../cycle-messages';
import { NoticeComponent } from '../../cycle-states.component';
import {
  offeredTemplates,
  offeredVersions,
  versionWords,
} from './binding-offer';
import { noticeOf, refusalOf } from './binding-refusal';
import { can } from '../../../../../core/backend/capabilities';
import { BINDING } from './binding-words';
import { CycleBindingApi } from './cycle-binding.api';

/**
 * A refusal that means the dialog's premise has gone: the page reads the binding again.
 * `FROZEN` is kept for the code the contract still defines, though means the
 * server no longer raises it.
 */
export type BindingGone = 'FROZEN' | 'STALE';

/**
 * Changing a cycle's report template: a template
 * on offer for the cycle's survey and one of its versions. The server checks the fit
 * and, for a version checked against another survey version, lists the
 * questions that changed; the change is then made only once they are confirmed. The request names the version the administrator saw bound, so a
 * change made meanwhile is refused rather than overwritten.
 */
@Component({
  selector: 'app-change-template-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, FIELD, IconComponent, NoticeComponent],
  templateUrl: './change-template-dialog.component.html',
  styleUrl: './change-template-dialog.component.scss',
})
export class ChangeTemplateDialogComponent {
  private readonly templatesApi = inject(ReportTemplatesApi);
  private readonly bindingApi = inject(CycleBindingApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = model(false);
  readonly cycle = input.required<CycleDetail>();
  readonly binding = input.required<CycleReportTemplateBinding>();
  readonly changed = output<CycleReportTemplateBinding>();
  readonly gone = output<BindingGone>();

  protected readonly words = BINDING;
  protected readonly lead = can('templateChangeAfterStart')
    ? BINDING.lead
    : BINDING.leadUntilStart;
  protected readonly templates = signal<
    readonly ReportTemplateSummary[] | null
  >(null);
  protected readonly templateId = signal('');
  protected readonly versions = signal<
    readonly ReportTemplateVersionSummary[] | null
  >(null);
  protected readonly versionId = signal('');
  protected readonly confirm = signal<ConfirmationNeededDetails | null>(null);
  protected readonly ticked = signal(false);
  protected readonly confirmMissing = signal(false);
  protected readonly problems = signal<readonly DefinitionProblem[] | null>(
    null,
  );
  protected readonly notice = signal<Notice | null>(null);
  protected readonly busy = signal(false);
  protected readonly versionWords = versionWords;
  protected readonly errorId = uniqueName('binding-confirm');

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.start());
    });
  }

  protected inUse(template: ReportTemplateSummary): boolean {
    return template.id === this.binding().templateId;
  }

  protected chooseTemplate(event: Event): void {
    this.templateId.set(valueOf(event));
    this.cleared();
    this.loadVersions();
  }

  protected chooseVersion(event: Event): void {
    this.versionId.set(valueOf(event));
    this.cleared();
  }

  protected tick(event: Event): void {
    this.ticked.set((event.target as HTMLInputElement).checked);
    this.confirmMissing.set(false);
  }

  protected send(): void {
    const versionId = this.versionId() as ReportTemplateVersionId;
    if (this.busy() || versionId === ('' as ReportTemplateVersionId)) return;
    if (versionId === this.binding().templateVersionId) {
      this.notice.set({ ...this.words.sameVersion, tone: 'failure' });
      return;
    }
    const confirm = this.confirm();
    if (confirm && !this.ticked()) {
      this.confirmMissing.set(true);
      return;
    }
    this.busy.set(true);
    this.notice.set(null);
    this.bindingApi
      .change(this.cycle().id, {
        templateVersionId: versionId,
        expectedCurrentVersionId: this.binding().templateVersionId,
        confirmedChangedQuestions:
          confirm?.changedQuestions.map((q) => q.questionId) ?? [],
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (binding) => {
          this.busy.set(false);
          this.open.set(false);
          this.changed.emit(binding);
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          this.refused(failure);
        },
      });
  }

  private refused(failure: unknown): void {
    const refusal = refusalOf(failure);
    switch (refusal.kind) {
      case 'CONFIRM':
        this.confirm.set(refusal.details);
        this.ticked.set(false);
        return;
      case 'DOES_NOT_FIT':
        this.problems.set(refusal.problems);
        return;
      case 'SAID':
        this.notice.set(refusal.notice);
        return;
      default:
        this.open.set(false);
        this.gone.emit(refusal.kind);
    }
  }

  private start(): void {
    this.templates.set(null);
    this.versions.set(null);
    this.templateId.set('');
    this.versionId.set('');
    this.cleared();
    forkJoin({
      page: this.templatesApi.list({ page: 1, pageSize: MAX_PAGE_SIZE }),
      survey: this.templatesApi.surveyVersion(this.cycle().surveyVersion.id),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ page, survey }) => {
          const offered = offeredTemplates(page.items, survey.surveyId);
          const current = offered.find((t) => this.inUse(t)) ?? offered[0];
          this.templates.set(offered);
          this.templateId.set(current?.id ?? '');
          this.loadVersions();
        },
        error: (failure: unknown) => {
          this.templates.set([]);
          this.notice.set(noticeOf(failure, this.words.choicesFailed));
        },
      });
  }

  private loadVersions(): void {
    const id = this.templateId() as ReportTemplateId;
    this.versions.set(null);
    this.versionId.set('');
    if (id === ('' as ReportTemplateId)) return;
    this.templatesApi
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          if (detail.id !== this.templateId()) return;
          const versions = offeredVersions(detail);
          const bound = versions.find(
            (v) => v.id === this.binding().templateVersionId,
          );
          this.versions.set(versions);
          this.versionId.set((bound ?? versions[0])?.id ?? '');
        },
        error: (failure: unknown) => {
          this.versions.set([]);
          this.notice.set(noticeOf(failure, this.words.choicesFailed));
        },
      });
  }

  /** A new choice clears what was said of the last one. */
  private cleared(): void {
    this.confirm.set(null);
    this.ticked.set(false);
    this.confirmMissing.set(false);
    this.problems.set(null);
    this.notice.set(null);
  }
}

function valueOf(event: Event): string {
  return (event.target as HTMLSelectElement).value;
}
