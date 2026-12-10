import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  type IsoDateTime,
  type SurveyDetail,
  type SurveyId,
  type SurveyVersionDetail,
  isId,
} from '@orbit360/contract';
import { type Subscription, firstValueFrom } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { SessionService } from '../../../core/auth';
import type { Edit } from './draft/draft-edits';
import {
  type DraftQuestion,
  type DraftSection,
  type SurveyDraft,
  emptyDraft,
  fromDefinition,
  toSaveRequest,
  withKeysOf,
} from './draft/draft-model';
import {
  type EditableStep,
  WIZARD_STEPS,
  type WizardStep,
  problemsOf,
  stepStatesOf,
} from './draft/draft-rules';
import {
  type SurveyAction,
  type SurveyMessage,
  messageFor,
} from './interim/survey-messages';
import { actionsFor } from './survey-actions';
import { SurveyApi } from './survey-api.service';

/** The word that stands in an address for a survey not yet created. */
export const NEW_SURVEY = 'new';

export type LoadState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'READY' }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'FAILED'; readonly message: SurveyMessage };

/** Where the working copy stands against what the server holds. */
export type SaveState =
  | 'CLEAN'
  | 'DIRTY'
  | 'SAVING'
  | 'NOT_SAVED'
  | 'PUBLISHING';

/** An action that did not go through: the words for it, and what it failed with. */
export interface ActionFailure {
  readonly action: Extract<SurveyAction, 'SAVE' | 'PUBLISH'>;
  readonly message: SurveyMessage;
  /** What the call failed with; null where the wizard's own rules stopped it. */
  readonly error: unknown;
}

const LOADING: LoadState = { kind: 'LOADING' };
const READY: LoadState = { kind: 'READY' };
const NOT_FOUND: LoadState = { kind: 'NOT_FOUND' };
const NOT_VALID: SurveyMessage = {
  title: 'The draft was not saved.',
  next: 'Fix the fields marked.',
};

/**
 * One survey open in the workspace: what the server last sent,
 * the working copy, whether the two differ, and the state of a save or a publication.
 * It is provided by the workspace's route, so every step and the preview share it and
 * moving between them loses nothing.
 *
 * "Saved" is said only from the server's answer, and a refusal never clears the
 * working copy.
 */
@Injectable()
export class SurveyDraftStore {
  private readonly api = inject(SurveyApi);
  private readonly session = inject(SessionService);

  private readonly opened = signal<string | null>(null);
  private readonly loading = signal<LoadState>(LOADING);
  private readonly held = signal<SurveyDetail | null>(null);
  private readonly working = signal<SurveyDraft>(emptyDraft());
  private readonly busy = signal<'SAVING' | 'PUBLISHING' | null>(null);
  private readonly failed = signal<ActionFailure | null>(null);
  private readonly shown = signal<ReadonlySet<EditableStep>>(new Set());
  private readonly sectionKey = signal<string | null>(null);
  private readonly questionKey = signal<string | null>(null);
  private reading: Subscription | null = null;
  private saving: Promise<boolean> | null = null;

  readonly loadState = this.loading.asReadonly();
  /** The survey as the server last sent it; null for a survey not yet created. */
  readonly server = this.held.asReadonly();
  /** The working copy. Every edit replaces it; nothing changes it in place. */
  readonly draft = this.working.asReadonly();
  readonly failure = this.failed.asReadonly();

  /** What the working copy would be stored as, set against what the server holds. */
  private readonly storedBody = computed(() => {
    const server = this.held();
    return bodyOf(server ? fromDefinition(server.definition) : emptyDraft());
  });
  /** Computed, never set: undoing an edit by hand makes the draft clean again. */
  readonly isDirty = computed(
    () => bodyOf(this.working()) !== this.storedBody(),
  );

  readonly problems = computed(() => problemsOf(this.working()));
  readonly stepStates = computed(() =>
    stepStatesOf(this.working(), this.problems()),
  );

  readonly saveState = computed<SaveState>(() => {
    const busy = this.busy();
    if (busy) {
      return busy;
    }
    if (this.failed()?.action === 'SAVE') {
      return 'NOT_SAVED';
    }
    return this.isDirty() ? 'DIRTY' : 'CLEAN';
  });
  /** When the server last stored the survey: the time "Saved at" shows. */
  readonly savedAt = computed<IsoDateTime | null>(
    () => this.held()?.updatedAt ?? null,
  );

  /** The rule for the survey as it stands; a survey being created is a first draft. */
  readonly actions = computed(() => {
    const server = this.held();
    return server
      ? actionsFor(server.status, server.hasDraft)
      : actionsFor('DRAFT', true);
  });

  /** The section whose questions are shown: the one chosen, or the first. */
  readonly selectedSection = computed<DraftSection | null>(() => {
    const sections = this.working().sections;
    return (
      sections.find((section) => section.key === this.sectionKey()) ??
      sections[0] ??
      null
    );
  });
  /** The question last selected, while the section shown still holds it. */
  readonly selectedQuestion = computed<DraftQuestion | null>(
    () =>
      this.selectedSection()?.questions.find(
        (question) => question.key === this.questionKey(),
      ) ?? null,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reading?.unsubscribe());
  }

  /** Whether this survey is the one held, read and ready. */
  isOpen(surveyId: string): boolean {
    return this.opened() === surveyId && this.loading().kind === 'READY';
  }

  /** Whether the problems of a step are shown: only once the person has tried to move on or to save. */
  shows(step: EditableStep): boolean {
    return this.shown().has(step);
  }

  /**
   * What is wrong with one field of one item, in words, once it is to be shown: after
   * the person has tried to move on or to save, not while they type. Empty where nothing is wrong, or nothing is shown yet.
   */
  messageAt(key: string, field: string): string {
    const problem = this.problems().find(
      (candidate) =>
        candidate.key === key &&
        candidate.field === field &&
        this.shown().has(candidate.step),
    );
    return problem?.message ?? '';
  }

  /**
   * Opens the survey an address names: `new`, or an identifier. Anything else is shown
   * as not found without a request. The survey already open is
   * left as it is.
   */
  open(surveyId: string): void {
    if (this.opened() === surveyId) {
      return;
    }
    this.close();
    this.opened.set(surveyId);
    if (surveyId === NEW_SURVEY) {
      this.loading.set(READY);
    } else if (isId<SurveyId>(surveyId)) {
      this.read(surveyId);
    } else {
      this.loading.set(NOT_FOUND);
    }
  }

  /** "Try again", after the survey could not be read. */
  reload(): void {
    const surveyId = this.opened();
    if (isId<SurveyId>(surveyId)) {
      this.read(surveyId);
    }
  }

  /** The workspace has been left: nothing of the survey is kept. */
  close(): void {
    this.reading?.unsubscribe();
    this.opened.set(null);
    this.loading.set(LOADING);
    this.held.set(null);
    this.working.set(emptyDraft());
    this.failed.set(null);
    this.shown.set(new Set());
    this.sectionKey.set(null);
    this.questionKey.set(null);
  }

  /** One of the pure functions of `draft-edits.ts`. A survey with no draft is not edited. */
  edit(change: Edit): void {
    if (!this.actions().edit) {
      return;
    }
    this.working.update(change);
    // A further edit after a failed save is unsaved changes again.
    this.failed.set(null);
  }

  selectSection(key: string): void {
    this.sectionKey.set(key);
  }

  selectQuestion(key: string | null): void {
    this.questionKey.set(key);
  }

  /**
   * Saves the draft: creates the survey with the route where there is none, and otherwise
   * sends the whole draft with the route. With nothing changed it sends nothing. A second
   * call while one is in flight shares its outcome and sends nothing. Resolves to whether the draft is now saved.
   */
  save(): Promise<boolean> {
    this.saving ??= this.saveOnce().finally(() => (this.saving = null));
    return this.saving;
  }

  /**
   * A move from one step to another, by the foot's button or the stepper: where the
   * person ends up. A move back checks and saves nothing. A move
   * forward stops at the first step that is not valid and shows what is wrong there;
   * it saves first where there are unsaved changes, and stays put when that save fails.
   */
  async moveTo(from: WizardStep, to: WizardStep): Promise<WizardStep> {
    const [start, end] = [WIZARD_STEPS.indexOf(from), WIZARD_STEPS.indexOf(to)];
    if (end <= start) {
      return to;
    }
    const states = this.stepStates();
    const stop =
      WIZARD_STEPS.slice(start, end).find((step) => !states[step].valid) ?? to;
    if (stop !== to && stop !== 'review') {
      this.show(stop);
    }
    if (stop === from) {
      return from;
    }
    // A draft that a later step must first put right cannot be saved yet: the move is
    // made towards that step, and the changes stay marked as unsaved.
    const savable = !this.problems().some((problem) => problem.blocksSave);
    return !savable || (await this.save()) ? stop : from;
  }

  /**
   * Publishes the stored draft. Asked for only when what is on screen is what
   * is stored and the draft is complete. Resolves to the version created,
   * or to null when nothing was published.
   */
  async publish(): Promise<SurveyVersionDetail | null> {
    const server = this.held();
    if (
      !server ||
      this.busy() ||
      this.isDirty() ||
      !this.stepStates().review.valid
    ) {
      return null;
    }
    this.busy.set('PUBLISHING');
    this.failed.set(null);
    try {
      const version = await firstValueFrom(
        this.api.publish(server.id, { editCounter: server.editCounter }),
      );
      // The survey as reading it would now return it.
      this.held.set({
        id: server.id,
        status: 'PUBLISHED',
        hasDraft: false,
        editCounter: version.surveyEditCounter,
        latestVersion: {
          id: version.id,
          title: version.definition.title,
          versionNumber: version.versionNumber,
        },
        isDraftUnchanged: false,
        definition: version.definition,
        updatedBy: version.publishedBy,
        updatedAt: version.publishedAt,
      });
      this.working.set(fromDefinition(version.definition));
      return version;
    } catch (error) {
      this.fail('PUBLISH', error);
      return null;
    } finally {
      this.busy.set(null);
    }
  }

  private show(...steps: readonly EditableStep[]): void {
    this.shown.update((shown) => new Set([...shown, ...steps]));
  }

  private read(surveyId: SurveyId): void {
    this.reading?.unsubscribe();
    this.loading.set(LOADING);
    this.reading = this.api.get(surveyId).subscribe({
      next: (survey) => {
        this.held.set(survey);
        this.working.set(fromDefinition(survey.definition));
        this.loading.set(READY);
      },
      error: (error: unknown) =>
        this.loading.set(
          error instanceof ApiFailure && error.code === 'NOT_FOUND'
            ? NOT_FOUND
            : { kind: 'FAILED', message: this.words('LOAD', error) },
        ),
    });
  }

  private async saveOnce(): Promise<boolean> {
    if (this.busy() || !this.actions().edit) {
      return false;
    }
    const unsavable = this.problems().filter((problem) => problem.blocksSave);
    if (unsavable.length > 0) {
      // Nothing is sent: the wizard's own rules say what is wrong first.
      this.show(...unsavable.map((problem) => problem.step));
      this.failed.set({ action: 'SAVE', message: NOT_VALID, error: null });
      return false;
    }
    if (!this.isDirty()) {
      this.failed.set(null);
      return true;
    }
    const sent = this.working();
    const server = this.held();
    this.busy.set('SAVING');
    this.failed.set(null);
    try {
      const body = toSaveRequest(sent, server?.editCounter ?? 0);
      const answer = await firstValueFrom(
        server
          ? this.api.saveDraft(server.id, body)
          : this.api.create({
              title: body.title,
              description: body.description,
              displayMode: body.displayMode,
            }),
      );
      this.take(answer, sent);
      return true;
    } catch (error) {
      this.fail('SAVE', error);
      return false;
    } finally {
      this.busy.set(null);
    }
  }

  /** The server's answer to a save takes the place of the working copy. */
  private take(answer: SurveyDetail, sent: SurveyDraft): void {
    const editedMeanwhile = this.working() !== sent;
    this.held.set(answer);
    // The first save of a new survey gives it its address; the store stays the same.
    this.opened.set(answer.id);
    if (!editedMeanwhile) {
      this.working.set(withKeysOf(sent, fromDefinition(answer.definition)));
    }
    // What was typed while the save was in flight stays, as unsaved changes; the whole
    // draft is sent again with the next save.
    this.session.lastSavedAt.set(new Date(answer.updatedAt));
  }

  private fail(action: ActionFailure['action'], error: unknown): void {
    this.failed.set({ action, message: this.words(action, error), error });
  }

  private words(action: SurveyAction, error: unknown): SurveyMessage {
    return messageFor(error, action, this.session.person()?.id ?? null);
  }
}

/** A working copy as it would be stored, written out so that two can be compared. */
function bodyOf(draft: SurveyDraft): string {
  return JSON.stringify(toSaveRequest(draft, 0));
}
