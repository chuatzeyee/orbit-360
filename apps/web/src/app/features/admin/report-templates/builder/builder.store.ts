import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  REEL_REPORT_TEMPLATE_ID,
  type DefinitionProblem,
  type DesignBlock,
  type DesignPage,
  type ReportDesign,
  type ReportTemplateDetail,
  type ReportTemplateId,
  type ResolvedDesign,
  type SurveyDefinition,
} from '@orbit360/contract';
import {
  reportDesignCheckCheckDesign as check,
  reportDesignCheckDesignCompleteness as completeness,
  reportDesignCheckDesignFit as fit,
  reportDesignMigrateDesignOf as migrate,
  reportDesignResolveCommentsShown as comments,
  reportDesignResolveResolveDesign as resolve,
} from '@orbit360/engine';
import { EMPTY, type Subscription, switchMap } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import { can } from '../../../../core/backend/capabilities';
import { ReportTemplatesApi } from '../data/report-templates.api';
import { type TemplateMessage, messageFor } from '../template-messages';
import { blockOf } from './model/block-edits';
import {
  type History,
  canRedo,
  canUndo,
  commit,
  redo,
  startHistory,
  undo,
} from './model/history';
import { BuilderData } from './preview/builder-data';

export type BuilderState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'FAILED'; readonly message: TemplateMessage }
  | { readonly kind: 'READY'; readonly detail: ReportTemplateDetail };

/** What the right-hand column shows: the selection's settings, or the theme. */
export type SidePanel = 'SELECTION' | 'THEME';

/** The tabs of the inspector: a block's, and a page's own. */
export type InspectorTab = 'PAGE' | 'CONTENT' | 'QUERY' | 'LOOK' | 'MOTION';

const NAME_TAKEN: DefinitionProblem = {
  path: 'name',
  message: 'Another report template has this name. Choose another.',
};
const NO_NAME: DefinitionProblem = {
  path: 'name',
  message: 'Give the template a name.',
};

/**
 * The builder's state: the template as read, the design as edited with its
 * history, the name, what is selected, the edit token and the problems.
 * A design is a value that never changes; every edit is a function from one
 * design to the next. Saving is explicit and sends the whole draft with the
 * token it was loaded with; a save from an earlier token keeps every change
 * on the page and offers the current draft.
 */
@Injectable()
export class BuilderStore {
  private readonly api = inject(ReportTemplatesApi);
  readonly data = inject(BuilderData);

  readonly state = signal<BuilderState>({ kind: 'LOADING' });
  private readonly history = signal<History<ReportDesign> | null>(null);
  /** The design as it was last read or saved. */
  private readonly stored = signal<ReportDesign | null>(null);
  private readonly storedName = signal('');
  readonly name = signal('');
  readonly saving = signal(false);
  readonly publishing = signal(false);
  readonly stale = signal(false);
  /** What the last refused call said that belongs beside no setting. */
  readonly notice = signal<TemplateMessage | null>(null);
  /** The version number just published, for the page to say so. */
  readonly published = signal<number | null>(null);
  /** What the questionnaire of a design for one questionnaire asks, in its latest version. */
  readonly survey = signal<SurveyDefinition | null>(null);

  /** The page shown on the canvas, and the block chosen on it. */
  private readonly pageAt = signal(0);
  private readonly blockId = signal<string | null>(null);
  readonly side = signal<SidePanel>('SELECTION');
  /** The tab of the inspector asked for; the inspector shows the nearest the selection has. */
  readonly tab = signal<InspectorTab>('CONTENT');
  /** Said to assistive technology after a move: what moved, and where to. */
  readonly said = signal('');
  /** Asks for the focus after an action that took it away: on a block of the canvas, on the page's Add block where there is none, or on the page's name. */
  readonly focusOn = signal<{
    readonly blockId: string | null;
    readonly turn: number;
    readonly name?: boolean;
  } | null>(null);
  /** Asks the canvas to play an entrance again: a block's, or the page's where no block is named. */
  readonly replay = signal<{
    readonly blockId: string | null;
    readonly turn: number;
  } | null>(null);

  private readonly serverProblems = signal<readonly DefinitionProblem[]>([]);
  private editCounter = 0;
  private reading: Subscription | null = null;

  readonly detail = computed(() => {
    const state = this.state();
    return state.kind === 'READY' ? state.detail : null;
  });
  readonly design = computed(() => this.history()?.present ?? null);
  readonly canUndo = computed(() => {
    const history = this.history();
    return history !== null && canUndo(history) && !this.readOnly();
  });
  readonly canRedo = computed(() => {
    const history = this.history();
    return history !== null && canRedo(history) && !this.readOnly();
  });
  readonly dirty = computed(
    () =>
      !this.readOnly() &&
      (this.design() !== this.stored() || this.name() !== this.storedName()),
  );
  /** The two seeded reports and a template with no draft are shown, never edited. */
  readonly readOnly = computed(() => {
    const detail = this.detail();
    return !detail || isFixed(detail) || detail.draft === null;
  });
  /** Whether this is one of the two reports that can never be changed. */
  readonly fixed = computed(() => {
    const detail = this.detail();
    return detail !== null && isFixed(detail);
  });

  readonly pageIndex = computed(() => {
    const pages = this.design()?.pages.length ?? 1;
    return Math.min(Math.max(this.pageAt(), 0), pages - 1);
  });
  readonly page = computed<DesignPage | null>(
    () => this.design()?.pages[this.pageIndex()] ?? null,
  );
  readonly block = computed<DesignBlock | null>(() => {
    const design = this.design();
    return design ? blockOf(design, this.pageIndex(), this.blockId()) : null;
  });

  /** The keys of the sections a query may name; empty for a design for any questionnaire. */
  readonly sections = computed<readonly string[]>(() => {
    const design = this.design();
    const survey = this.survey();
    return design && survey ? fit.sectionKeysOf(design, survey) : [];
  });

  /** The design drawn from the results in hand: what the canvas, the stills and the preview show. */
  readonly resolved = computed<ResolvedDesign | null>(() => {
    const design = this.design();
    const data = this.data.state();
    if (!design || data.kind !== 'READY') return null;
    try {
      return resolve.resolveDesign(design, data.report);
    } catch {
      // A design the checks refuse may not resolve; its problems say why.
      return null;
    }
  });

  /** The engine's findings on the design as it stands, then the server's at places the engine finds nothing wrong with. */
  readonly problems = computed<readonly DefinitionProblem[]>(() => {
    const design = this.design();
    const detail = this.detail();
    if (!design || !detail || this.readOnly()) return [];
    const local = [
      ...(this.name().trim() === '' ? [NO_NAME] : []),
      ...localProblems(design, detail, this.survey()),
    ];
    const server = this.serverProblems().filter(
      (problem) => !local.some((found) => found.path === problem.path),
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
      error: (error: unknown) => this.state.set(failedState(error)),
    });
  }

  /** After a stale save: the draft as it now stands, in place of the changes on the page. */
  loadCurrent(): void {
    const detail = this.detail();
    if (detail) this.load(detail.id);
  }

  /** One edit. With a key, edits that follow one another without a rest are one step of the history. */
  edit(change: (design: ReportDesign) => ReportDesign, key?: string): void {
    const history = this.history();
    if (!history || this.readOnly()) return;
    this.history.set(
      commit(history, change(history.present), { key, at: Date.now() }),
    );
  }

  undo(): void {
    const history = this.history();
    if (history && this.canUndo()) this.history.set(undo(history));
  }

  redo(): void {
    const history = this.history();
    if (history && this.canRedo()) this.history.set(redo(history));
  }

  rename(name: string): void {
    if (!this.readOnly()) this.name.set(name);
  }

  /** Shows a page on the canvas, with one of its blocks chosen or none. */
  select(page: number, blockId: string | null = null): void {
    this.pageAt.set(page);
    this.blockId.set(blockId);
    this.side.set('SELECTION');
  }

  selectBlock(blockId: string | null): void {
    this.select(this.pageIndex(), blockId);
  }

  /** Says something to assistive technology, again even where it was the last thing said. */
  say(words: string): void {
    this.said.set(this.said() === words ? `${words}\u00a0` : words);
  }

  /** Plays a block's entrance on the canvas, or the page's. */
  play(blockId: string | null): void {
    this.replay.update((last) => ({ blockId, turn: (last?.turn ?? 0) + 1 }));
  }

  /** Saves the draft; `then` runs once it is stored, as publishing a changed draft needs. */
  save(then?: () => void): void {
    const detail = this.detail();
    const design = this.design();
    if (!detail || !design || this.saving() || this.readOnly()) return;
    this.saving.set(true);
    this.notice.set(null);
    this.api
      .saveDraft(detail.id, {
        editCounter: this.editCounter,
        name: this.name().trim(),
        description: detail.description,
        definition: design,
      })
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.saved(saved, design);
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
        this.take(started);
      },
      error: (error: unknown) =>
        this.notice.set(messageFor(error, 'START_DRAFT')),
    });
  }

  /** The template as the server has it: the draft with a new history, its token and its problems. */
  private take(detail: ReportTemplateDetail): void {
    this.state.set({ kind: 'READY', detail });
    const design = detail.draft
      ? migrate.designOf(detail.draft.definition)
      : null;
    this.history.set(design ? startHistory(design) : null);
    this.stored.set(design);
    this.name.set(detail.name);
    this.storedName.set(detail.name);
    this.editCounter = detail.draft?.editCounter ?? 0;
    this.serverProblems.set(detail.draft?.problems ?? []);
    this.stale.set(false);
  }

  /** After a save: the history is kept, so what was saved can still be undone. */
  private saved(detail: ReportTemplateDetail, design: ReportDesign): void {
    this.state.set({ kind: 'READY', detail });
    this.stored.set(design);
    this.name.set(detail.name);
    this.storedName.set(detail.name);
    this.editCounter = detail.draft?.editCounter ?? 0;
    this.serverProblems.set(detail.draft?.problems ?? []);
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
        this.serverProblems.set(
          fields.map(({ path, message }) => ({
            path: path.replace(/^definition\.?/, ''),
            message,
          })),
        );
        if (fields.length === 0) this.notice.set(messageFor(error, action));
        return;
      }
      default:
        this.notice.set(messageFor(error, action));
    }
  }

  /** The latest version, shown read only where there is no draft to edit. */
  private readLatestVersion(detail: ReportTemplateDetail): void {
    const latest = detail.versions[0];
    if (detail.draft || !latest) return;
    this.api.version(detail.id, latest.id).subscribe({
      next: (version) => {
        const design = migrate.designOf(version.definition);
        this.history.set(startHistory(design));
        this.stored.set(design);
      },
      error: (error: unknown) => this.notice.set(messageFor(error, 'LOAD')),
    });
  }

  /** The questionnaire's latest version, for the sections a query may name. */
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
        // Without the questionnaire no section can be named; the design can still be edited.
        error: () => this.survey.set(null),
      });
  }
}

const isFixed = (detail: ReportTemplateDetail): boolean =>
  detail.isStandard || detail.id === REEL_REPORT_TEMPLATE_ID;

/** What the engine finds: the checks of a design as sent, then what stands between it and publication. */
function localProblems(
  design: ReportDesign,
  detail: ReportTemplateDetail,
  survey: SurveyDefinition | null,
): readonly DefinitionProblem[] {
  const checked = check.checkDesign(design);
  if (!checked.ok) return checked.problems;
  return [
    ...completeness.designPublicationProblems(
      design,
      detail.scope,
      detail.scope === 'SURVEY' ? survey : null,
    ),
    // Said here, before any call: the database would refuse the publication.
    ...(can('designsLeavingCommentsOut') || comments.showsEveryComment(design)
      ? []
      : [EVERY_COMMENT]),
  ];
}

/** What stands between a design and publication where every comment must be shown. */
const EVERY_COMMENT: DefinitionProblem = {
  path: 'pages',
  message:
    'Add a Comments block that shows all questions and every group. A report must show every comment',
};

function failedState(error: unknown): BuilderState {
  if (
    error instanceof ApiFailure &&
    error.code === 'REPORT_TEMPLATE_NOT_FOUND'
  ) {
    return { kind: 'NOT_FOUND' };
  }
  return { kind: 'FAILED', message: messageFor(error, 'LOAD') };
}
