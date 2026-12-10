import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  type AssignmentDetail,
  type AssignmentId,
  type AssignmentProgress,
  type QuestionId,
  type SectionId,
  type SurveyDefinition,
  isId,
} from '@orbit360/contract';
import { type Subscription, firstValueFrom } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import type { FieldError } from '../../../shared/ui';
import { submittedAddress } from '../addresses';
import { AssignmentsApi } from '../data/assignments.api';
import { type AnswerValue, NO_ANSWER } from '../form/answers';
import { type FormMode, mayPass, modeAfter, modeOf } from '../form/form-mode';
import { MemberAnswers } from '../form/member-answers';
import {
  type MissingInSection,
  type ValueOf,
  missingBySection,
  optionalBySection,
  progressOf,
} from '../form/progress';
import { frameId } from '../form/question/question-frame.component';
import { SaveEngine, type SaveStatus } from '../form/save-engine';
import { AssignmentSaveTransport } from '../form/save-transport';
import {
  ANSWERS_DO_NOT_FIT,
  FORM,
  missingEntry,
  missingInSection,
  optionalEntry,
  optionalNoAnswer,
  stillMissing,
  unansweredTitle,
} from '../words';

/** An opened assignment, with its answers in the page and the engine that saves them. */
interface OpenForm {
  readonly detail: AssignmentDetail;
  readonly member: MemberAnswers;
  readonly engine: SaveEngine;
}

type State =
  | { readonly mode: 'LOADING' }
  | { readonly mode: FormMode; readonly failure: unknown }
  | { readonly mode: FormMode; readonly form: OpenForm };

const NOTHING_COUNTED: AssignmentProgress = {
  answered: 0,
  required: 0,
  answeredCount: 0,
  questionCount: 0,
  sections: [],
};
const ANSWER_DOES_NOT_FIT =
  'This answer does not fit the question. Change it, then submit again.';

/** Each question's place in the whole form, counted from 1. */
function numbersOf(survey: SurveyDefinition): ReadonlyMap<QuestionId, number> {
  return new Map(
    survey.sections
      .flatMap((section) => section.questions)
      .map((question, index) => [question.id, index + 1]),
  );
}

/**
 * The form for one ratee. It lives exactly as long as its
 * page. Everything the page shows is worked out from what is held here: the mode,
 * the assignment as loaded, its answers, and the engine that saves them. Nothing is
 * written to the browser's storage.
 */
@Injectable()
export class AssignmentFormStore {
  private readonly api = inject(AssignmentsApi);
  private readonly router = inject(Router);

  private readonly state = signal<State>({ mode: 'LOADING' });
  private readonly section = signal<SectionId | null>(null);
  /** The rater has asked to submit: from then on a required question without an answer is marked. */
  private readonly checked = signal(false);
  /** Sections the rater has moved on from: their required questions without an answer are marked. */
  private readonly leftBehind = signal<ReadonlySet<SectionId>>(new Set());
  /** Questions the server named in refusing a submission, with what is wrong with each. */
  private readonly named = signal<ReadonlyMap<QuestionId, string>>(new Map());
  private readonly listed = signal<readonly FieldError[]>([]);
  private readonly listedAs = signal('');
  private readonly stopped = signal<unknown>(null);
  private readonly sending = signal(false);
  private readonly problem = signal<'NOT_SAVED' | 'NOT_SUBMITTED' | null>(null);
  private asked = '';
  private reading: Subscription | null = null;

  /** Exactly one mode at a time, so the page is never blank. */
  readonly mode = computed(() => this.state().mode);
  /** The assignment as the server sent it; null while there is no form. */
  readonly detail = computed(() => this.open()?.detail ?? null);
  /** The failure behind a mode that has no form, for its request identifier. */
  readonly failure = computed(() => {
    const state = this.state();
    return 'failure' in state ? state.failure : null;
  });
  readonly currentSection = this.section.asReadonly();
  /** A save was refused for a reason this page cannot act on: it can save no more, and says so. */
  readonly halted = this.stopped.asReadonly();
  /** Nothing can be entered: the form is not editable, or it can no longer save. */
  readonly readonly = computed(
    () => this.mode() !== 'EDITABLE' || this.stopped() !== null,
  );
  /** The summary of missing answers, as it stood when the rater last asked to submit. */
  readonly summary = this.listed.asReadonly();
  /** What that summary is a list of. */
  readonly summaryHeading = this.listedAs.asReadonly();
  /** The confirming dialog is open. */
  readonly confirming = signal(false);
  /** A confirmed submission is awaiting its answer. */
  readonly submitting = this.sending.asReadonly();
  /** Why the last submission did not happen, where the rater has to be told. */
  readonly submitProblem = this.problem.asReadonly();

  /** Answers given out of every question, and required ones out of required, counted from what is on screen. */
  readonly progress = computed(() => {
    const form = this.open();
    return form
      ? progressOf(form.detail.survey, form.member.value)
      : NOTHING_COUNTED;
  });
  readonly saveStatus = computed<SaveStatus | null>(
    () => this.open()?.engine.status() ?? null,
  );
  /** How many optional questions have no answer, which the dialog says. */
  readonly optionalLeft = computed(() => {
    const form = this.open();
    return form
      ? optionalBySection(form.detail.survey, form.member.value).reduce(
          (sum, { questions }) => sum + questions.length,
          0,
        )
      : 0;
  });
  /**
   * The required questions without an answer, once the rater has asked to submit, and
   * in any section the rater has moved on from.
   */
  private readonly needing = computed<ReadonlySet<QuestionId>>(() => {
    const form = this.open();
    if (!form) {
      return new Set();
    }
    const left = this.leftBehind();
    return new Set(
      this.missing(form)
        .filter(({ section }) => this.checked() || left.has(section.id))
        .flatMap(({ questions }) => questions.map((question) => question.id)),
    );
  });
  private readonly numbers = computed(() => {
    const detail = this.detail();
    return detail ? numbersOf(detail.survey) : new Map<QuestionId, number>();
  });

  /** The value on screen for a question. */
  readonly value: ValueOf = (questionId) =>
    this.open()?.member.value(questionId) ?? NO_ANSWER;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.reading?.unsubscribe();
      const engine = this.open()?.engine;
      // What is not yet sent goes once more as the page is left; its answer is not
      // waited for. Saving before the page is left, and asking where that fails, is
      // the leave guard's.
      engine?.finish().catch(() => undefined);
      engine?.stop();
    });
  }

  /** Opens the assignment the address names. */
  load(assignmentId: string): void {
    this.reading?.unsubscribe();
    this.open()?.engine.stop();
    this.asked = assignmentId;
    this.checked.set(false);
    this.leftBehind.set(new Set());
    this.named.set(new Map());
    this.listed.set([]);
    this.stopped.set(null);
    this.sending.set(false);
    this.problem.set(null);
    this.confirming.set(false);
    if (!isId<AssignmentId>(assignmentId)) {
      // An address that names nothing well formed names no form.
      this.state.set({ mode: 'NOT_FOUND', failure: null });
      return;
    }
    this.state.set({ mode: 'LOADING' });
    this.reading = this.api.open(assignmentId).subscribe({
      next: (detail) => this.opened(detail),
      error: (failure: unknown) =>
        this.state.set({ mode: modeAfter(failure, 'OPENING'), failure }),
    });
  }

  /** "Try again", after a load that failed for a reason that may pass. */
  tryAgain(): void {
    this.load(this.asked);
  }

  /** The number a question has in the whole form. */
  numberOf(questionId: QuestionId): number {
    return this.numbers().get(questionId) ?? 0;
  }

  /** The rater has given, changed or cleared an answer. */
  answer(questionId: QuestionId, value: AnswerValue): void {
    const form = this.open();
    if (!form || this.readonly()) {
      return;
    }
    form.member.set(questionId, value);
    form.engine.changed();
    // What the server said of the old answer is not true of the new one, and a
    // summary that lists a question since answered would not be true either.
    this.named.update((named) => {
      const rest = new Map(named);
      rest.delete(questionId);
      return rest;
    });
    this.listed.set([]);
    this.problem.set(null);
  }

  /** What is wrong with a question's answer, in a sentence; '' when nothing is. */
  errorOf(questionId: QuestionId): string {
    const form = this.open();
    if (!form) {
      return '';
    }
    if (form.member.refused().has(questionId)) {
      return FORM.answerRefused;
    }
    return (
      this.named().get(questionId) ??
      (this.needing().has(questionId) ? FORM.answerNeeded : '')
    );
  }

  /**
   * A move between sections. It is never refused and changes no answer.
   * Moving on from a section of a form shown one at a time reminds the rater of what
   * they left without an answer there, required first, and marks the required ones. Moving back reminds of nothing.
   */
  goTo(sectionId: SectionId): void {
    const form = this.open();
    const sections = form?.detail.survey.sections ?? [];
    const from = sections.findIndex((s) => s.id === this.section());
    const to = sections.findIndex((s) => s.id === sectionId);
    this.section.set(sectionId);
    this.listed.set([]);
    if (
      !form ||
      this.readonly() ||
      form.detail.survey.displayMode !== 'SEQUENTIAL' ||
      from < 0 ||
      to <= from
    ) {
      return;
    }
    const left = sections[from];
    this.leftBehind.update((held) => new Set([...held, left.id]));
    const inLeft = ({ section }: MissingInSection) => section.id === left.id;
    const required = this.missing(form).filter(inLeft);
    const optional = this.optional(form).filter(inLeft);
    const requiredCount = this.countOf(required);
    const optionalCount = this.countOf(optional);
    this.list(
      [
        ...this.entries(required, form.detail.survey),
        ...this.entries(optional, form.detail.survey, optionalEntry),
      ],
      () =>
        unansweredTitle(
          requiredCount > 0 ? missingInSection(requiredCount, left.name) : '',
          optionalCount > 0
            ? optionalNoAnswer(
                optionalCount,
                requiredCount > 0 ? undefined : left.name,
              )
            : '',
        ),
    );
  }

  /** A link of a summary was followed: its section is shown, which is not a move on and reminds of nothing. */
  showSectionOf(sectionId: SectionId): void {
    this.section.set(sectionId);
  }

  /**
   * "Show unanswered questions" in the dialog: the dialog closes and the optional
   * questions without an answer are listed, each with a link to it.
   */
  showUnanswered(): void {
    const form = this.open();
    if (!form || this.sending()) {
      return;
    }
    this.confirming.set(false);
    const optional = this.optional(form);
    this.list(
      this.entries(optional, form.detail.survey, optionalEntry),
      (count) => optionalNoAnswer(count),
    );
  }

  /** "Try again now", after a save that failed for a reason that may pass. */
  tryAgainNow(): void {
    this.open()?.engine.tryAgainNow();
  }

  /**
   * The submit control was activated. With a required answer missing nothing is sent:
   * each such question is marked and listed. Otherwise the dialog asks.
   */
  pressSubmit(): void {
    const form = this.open();
    if (!form || this.readonly() || this.sending()) {
      return;
    }
    this.problem.set(null);
    const missing = this.missing(form);
    this.checked.set(true);
    if (missing.length === 0) {
      // Optional questions without an answer are told of in the dialog.
      this.listed.set([]);
      this.confirming.set(true);
      return;
    }
    // Required first, then the optional questions that were skipped, each with a link.
    const optional = this.optional(form);
    const requiredCount = this.countOf(missing);
    const optionalCount = this.countOf(optional);
    this.list(
      [
        ...this.entries(missing, form.detail.survey),
        ...this.entries(optional, form.detail.survey, optionalEntry),
      ],
      () =>
        unansweredTitle(
          stillMissing(requiredCount),
          optionalCount > 0 ? optionalNoAnswer(optionalCount) : '',
        ),
    );
    this.confirming.set(false);
  }

  /**
   * The rater confirmed in the dialog. Every change not yet saved is saved first, and
   * only when the server has confirmed it is the assignment submitted, with the
   * counter that save returned. A submission is never sent twice for one
   * confirmation.
   */
  async confirmSubmit(): Promise<void> {
    const form = this.open();
    if (!form || this.readonly() || this.sending()) {
      return;
    }
    this.sending.set(true);
    this.problem.set(null);
    try {
      await form.engine.finish();
    } catch {
      this.sending.set(false);
      this.confirming.set(false);
      // Where the refusal itself changed the page, the page already says why.
      if (this.mode() === 'EDITABLE' && this.stopped() === null) {
        this.problem.set('NOT_SAVED');
      }
      return;
    }
    try {
      await firstValueFrom(
        this.api.submit(form.detail.id, {
          saveCounter: form.member.saveCounter(),
        }),
      );
    } catch (failure) {
      this.sending.set(false);
      if (mayPass(failure)) {
        // The dialog stays: nothing is sent again until the rater presses.
        this.problem.set('NOT_SUBMITTED');
        return;
      }
      this.confirming.set(false);
      if (!this.marked(failure, form)) {
        form.engine.stop();
        this.refused(failure);
      }
      return;
    }
    form.engine.stop();
    await this.router.navigate(submittedAddress(form.detail.id));
  }

  private open(): OpenForm | null {
    const state = this.state();
    return 'form' in state ? state.form : null;
  }

  private opened(detail: AssignmentDetail): void {
    const member = new MemberAnswers(
      detail.id,
      detail.answers,
      detail.saveCounter,
      detail.status,
    );
    const engine = new SaveEngine(
      [member],
      new AssignmentSaveTransport(this.api),
      (failure) => this.refused(failure),
    );
    this.section.set(detail.survey.sections[0]?.id ?? null);
    this.state.set({
      mode: modeOf(detail.status, detail.cycle.status),
      form: { detail, member, engine },
    });
  }

  /** A save or a submission was refused for a reason that will not pass: the page acts on its code. */
  private refused(failure: unknown): void {
    const mode = modeAfter(failure, 'EDITING');
    const form = this.open();
    if (mode === 'READ_ONLY') {
      // Submitted elsewhere: what was submitted is read afresh from the server.
      this.load(this.asked);
    } else if (mode === 'CLOSED_WHILE_EDITING' && form) {
      // What was entered stays on screen and is never sent again.
      this.state.set({ mode, form });
    } else if (mode) {
      this.state.set({ mode, failure });
    } else {
      this.stopped.set(failure);
    }
  }

  /** Marks the questions a refused submission names. False where it names none. */
  private marked(failure: unknown, form: OpenForm): boolean {
    if (!(failure instanceof ApiFailure)) {
      return false;
    }
    const needed = failure.detailsFor('ASSIGNMENT_ANSWERS_NEEDED');
    const notValid = failure.detailsFor('ASSIGNMENT_ANSWERS_NOT_VALID');
    const named = new Map<QuestionId, string>([
      ...(needed?.assignment.questionIds ?? []).map(
        (id): [QuestionId, string] => [id, FORM.answerNeeded],
      ),
      ...(notValid?.answers ?? []).map((answer): [QuestionId, string] => [
        answer.questionId,
        ANSWER_DOES_NOT_FIT,
      ]),
    ]);
    if (named.size === 0) {
      return false;
    }
    const { survey } = form.detail;
    this.named.set(named);
    this.list(
      this.entries(
        survey.sections
          .map((section) => ({
            section,
            questions: section.questions.filter((q) => named.has(q.id)),
          }))
          .filter(({ questions }) => questions.length > 0),
        survey,
      ),
      notValid ? () => ANSWERS_DO_NOT_FIT : stillMissing,
    );
    return true;
  }

  private list(
    entries: readonly FieldError[],
    heading: (count: number) => string,
  ): void {
    this.listed.set(entries);
    this.listedAs.set(heading(entries.length));
  }

  private missing(form: OpenForm): readonly MissingInSection[] {
    return missingBySection(form.detail.survey, form.member.value);
  }

  private optional(form: OpenForm): readonly MissingInSection[] {
    return optionalBySection(form.detail.survey, form.member.value);
  }

  private countOf(bySection: readonly MissingInSection[]): number {
    return bySection.reduce((sum, { questions }) => sum + questions.length, 0);
  }

  /** The entries of the summary: each question under its section, by its number and its short name. */
  private entries(
    bySection: readonly MissingInSection[],
    survey: SurveyDefinition,
    entry: typeof missingEntry = missingEntry,
  ): readonly FieldError[] {
    const numbers = numbersOf(survey);
    return bySection.flatMap(({ section, questions }) =>
      questions.map((question) => ({
        fieldId: frameId(question.id),
        message: entry(
          section.name,
          numbers.get(question.id) ?? 0,
          question.title,
        ),
      })),
    );
  }
}
