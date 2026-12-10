import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import type {
  DefinitionProblem,
  ReportTemplateDefinition,
  ReportTemplateDetail,
  ReportTemplateId,
  SurveyDefinition,
} from '@orbit360/contract';
import { EMPTY, type Subscription, switchMap } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import { ReportTemplatesApi } from '../data/report-templates.api';
import { type TemplateMessage, messageFor } from '../template-messages';
import { localProblems, serverProblemsOf } from './problems';

export type EditorState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'FAILED'; readonly message: TemplateMessage }
  | { readonly kind: 'READY'; readonly detail: ReportTemplateDetail };

const NAME_TAKEN: DefinitionProblem = {
  path: 'name',
  message: 'Another report template has this name. Choose another.',
};

/**
 * The editor's state: the template as read, the draft as edited
 * (its name, description and definition), whether it is unsaved, its edit token, and
 * its problems. Saving is explicit and sends the whole draft with the
 * token it was loaded with; a save from an earlier token keeps every
 * change on the page and offers the current draft.
 */
@Injectable()
export class TemplateEditorStore {
  private readonly api = inject(ReportTemplatesApi);

  readonly state = signal<EditorState>({ kind: 'LOADING' });
  readonly definition = signal<ReportTemplateDefinition | null>(null);
  readonly name = signal('');
  readonly description = signal<string | null>(null);
  readonly dirty = signal(false);
  readonly saving = signal(false);
  readonly publishing = signal(false);
  readonly stale = signal(false);
  /** What the last refused call said that belongs beside no setting. */
  readonly notice = signal<TemplateMessage | null>(null);
  /** The version number just published, for the page to say so. */
  readonly published = signal<number | null>(null);
  /** The latest version's definition, shown read only where there is no draft. */
  readonly versionDefinition = signal<ReportTemplateDefinition | null>(null);
  /** The latest version's copyright line as its reports read it, beside its definition. */
  readonly versionCopyrightLine = signal<string | null>(null);
  /** What the template's survey asks, in its latest version; `null` until read, or for a general template. */
  readonly survey = signal<SurveyDefinition | null>(null);

  /** The server's problems: the draft's at its last save, or the last refusal's. */
  private readonly serverProblems = signal<readonly DefinitionProblem[]>([]);
  private editCounter = 0;
  private reading: Subscription | null = null;

  readonly detail = computed(() => {
    const state = this.state();
    return state.kind === 'READY' ? state.detail : null;
  });
  /** The standard, or a template with no draft: shown, never edited. */
  readonly readOnly = computed(() => {
    const detail = this.detail();
    return !detail || detail.isStandard || detail.draft === null;
  });
  /** The form's own findings, then the server's at settings the form finds nothing wrong with. */
  readonly problems = computed<readonly DefinitionProblem[]>(() => {
    const definition = this.definition();
    const local = definition ? localProblems(this.name(), definition) : [];
    // Where the form already says what is wrong at a setting, the server's word there is not repeated.
    const server = this.serverProblems().filter(
      (p) => !local.some((l) => l.path === p.path),
    );
    return [...local, ...server];
  });
  /** The version publishing would create. */
  readonly nextVersion = computed(
    () => (this.detail()?.latestVersionNumber ?? 0) + 1,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reading?.unsubscribe());
  }

  load(id: ReportTemplateId): void {
    this.reading?.unsubscribe();
    this.state.set({ kind: 'LOADING' });
    this.reading = this.api.get(id).subscribe({
      next: (detail) => {
        this.take(detail);
        this.readSurvey(detail);
        this.readLatestVersion(detail);
      },
      error: (error: unknown) => this.state.set(failedState(error, 'LOAD')),
    });
  }

  /** After a stale save: the draft as it now stands, in place of the changes on the page. */
  loadCurrent(): void {
    const detail = this.detail();
    if (detail) this.load(detail.id);
  }

  edit(
    change: (definition: ReportTemplateDefinition) => ReportTemplateDefinition,
  ): void {
    const definition = this.definition();
    if (!definition || this.readOnly()) return;
    const next = change(definition);
    if (next === definition) return;
    this.definition.set(next);
    this.dirty.set(true);
  }

  rename(name: string): void {
    this.name.set(name);
    this.dirty.set(true);
  }

  describe(description: string): void {
    this.description.set(description.trim() === '' ? null : description);
    this.dirty.set(true);
  }

  /** Saves the draft; `then` runs once it is stored, as publishing a changed draft needs. */
  save(then?: () => void): void {
    const detail = this.detail();
    const definition = this.definition();
    if (!detail || !definition || this.saving()) return;
    this.saving.set(true);
    this.notice.set(null);
    this.api
      .saveDraft(detail.id, {
        editCounter: this.editCounter,
        name: this.name(),
        description: this.description(),
        definition,
      })
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.take(saved);
          then?.();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.refused(error, 'SAVE');
        },
      });
  }

  publish(): void {
    const detail = this.detail();
    if (!detail || this.publishing()) return;
    this.publishing.set(true);
    this.notice.set(null);
    this.api.publish(detail.id, { editCounter: this.editCounter }).subscribe({
      next: (version) => {
        this.publishing.set(false);
        this.published.set(version.versionNumber);
        this.load(detail.id);
      },
      error: (error: unknown) => {
        this.publishing.set(false);
        this.refused(error, 'PUBLISH');
      },
    });
  }

  startDraft(): void {
    const detail = this.detail();
    if (!detail) return;
    this.notice.set(null);
    this.api.startDraft(detail.id).subscribe({
      next: (started) => {
        this.published.set(null);
        this.versionDefinition.set(null);
        this.versionCopyrightLine.set(null);
        this.take(started);
      },
      error: (error: unknown) =>
        this.notice.set(messageFor(error, 'START_DRAFT')),
    });
  }

  /** The template as the server now has it: the draft, its token and its problems. */
  private take(detail: ReportTemplateDetail): void {
    this.state.set({ kind: 'READY', detail });
    this.definition.set(detail.draft?.definition ?? null);
    this.name.set(detail.name);
    this.description.set(detail.description);
    this.editCounter = detail.draft?.editCounter ?? 0;
    this.serverProblems.set(detail.draft?.problems ?? []);
    this.dirty.set(false);
    this.stale.set(false);
  }

  private refused(error: unknown, action: 'SAVE' | 'PUBLISH'): void {
    if (!(error instanceof ApiFailure)) {
      this.notice.set(messageFor(error, action));
      return;
    }
    switch (error.code) {
      case 'REPORT_TEMPLATE_STALE':
        this.stale.set(true);
        this.notice.set(messageFor(error, action));
        return;
      case 'REPORT_TEMPLATE_NAME_TAKEN':
        this.serverProblems.set([NAME_TAKEN]);
        return;
      case 'REPORT_TEMPLATE_INCOMPLETE':
        this.serverProblems.set(
          error.detailsFor('REPORT_TEMPLATE_INCOMPLETE')?.problems ?? [],
        );
        return;
      case 'VALIDATION_FAILED': {
        const fields = error.detailsFor('VALIDATION_FAILED')?.fields ?? [];
        this.serverProblems.set(serverProblemsOf(fields));
        if (fields.length === 0) this.notice.set(messageFor(error, action));
        return;
      }
      default:
        this.notice.set(messageFor(error, action));
    }
  }

  /** The latest version, to be shown read only, where there is no draft to edit. */
  private readLatestVersion(detail: ReportTemplateDetail): void {
    const latest = detail.versions[0];
    this.versionDefinition.set(null);
    this.versionCopyrightLine.set(null);
    if (detail.draft || !latest) return;
    this.api.version(detail.id, latest.id).subscribe({
      next: (version) => {
        this.versionDefinition.set(version.definition);
        this.versionCopyrightLine.set(version.copyrightLine);
      },
      error: (error: unknown) => this.notice.set(messageFor(error, 'LOAD')),
    });
  }

  /** The survey's latest version, for the competencies, filters and short labels. */
  private readSurvey(detail: ReportTemplateDetail): void {
    if (!detail.survey) {
      this.survey.set(null);
      return;
    }
    this.api
      .survey(detail.survey.id)
      .pipe(
        switchMap((survey) =>
          survey.latestVersion
            ? this.api.surveyVersion(survey.latestVersion.id)
            : EMPTY,
        ),
      )
      .subscribe({
        next: (version) => this.survey.set(version.definition),
        // Without the survey the panels that name questions say so; the draft can still be edited.
        error: () => this.survey.set(null),
      });
  }
}

function failedState(error: unknown, action: 'LOAD'): EditorState {
  if (
    error instanceof ApiFailure &&
    error.code === 'REPORT_TEMPLATE_NOT_FOUND'
  ) {
    return { kind: 'NOT_FOUND' };
  }
  return { kind: 'FAILED', message: messageFor(error, action) };
}
