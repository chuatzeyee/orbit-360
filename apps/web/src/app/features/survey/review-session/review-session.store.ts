import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  MEMBER_REFUSAL_REASONS,
  type AssignmentId,
  type AssignmentProgress,
  type IsoDateTime,
  type QuestionId,
  type ReviewSessionDetail,
  type ReviewSessionId,
  type SectionId,
  type SubmitReviewSessionResult,
  type SurveyQuestion,
  type SurveySection,
  isId,
} from '@orbit360/contract';
import { type Subscription, firstValueFrom } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import type { FieldError, Who } from '../../../shared/ui';
import { type AnswerValue, NO_ANSWER, isAnswered } from '../form/answers';
import { mayPass, modeAfter } from '../form/form-mode';
import { MemberAnswers } from '../form/member-answers';
import { SaveEngine, type SaveStatus } from '../form/save-engine';
import {
  ANSWERS_DO_NOT_FIT,
  optionalNoAnswer,
  stillMissing,
  unansweredTitle,
} from '../words';
import { ReviewSessionApi } from './review-session.api';
import {
  type Gap,
  type OptionalGap,
  type Reviewee,
  canSubmitAll,
  conditionOf,
  countOf,
  fieldIdOf,
  firstGap,
  gapsOf,
  namesInWords,
  optionalGapsOf,
  parseFieldId,
  sectionsAcross,
  stillToGo,
} from './review-session.state';
import {
  REVIEW_SESSION,
  everyAnswerIn,
  gapEntry,
  missingFor,
  missingIn,
  optionalGapEntry,
  submittedFor,
} from './words';

/** An opened review session, with each member's answers in the page and the engine that saves them. */
interface OpenForm {
  readonly detail: ReviewSessionDetail;
  /** One for each member, in the order of `detail.members`. */
  readonly answers: readonly MemberAnswers[];
  readonly engine: SaveEngine;
}

type Load =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'NOT_FOUND' }
  | {
      readonly kind: 'CANNOT_BE_SHOWN' | 'FAILED';
      readonly failure: unknown;
    }
  | { readonly kind: 'READY'; readonly form: OpenForm };

/** The list of missing answers, as it stood when the rater last moved on or tried to submit. */
export interface Summary {
  readonly heading: string;
  readonly errors: readonly FieldError[];
}

/** Whom the confirming dialog is about. */
interface Asked {
  /** "Submit feedback", or "Submit for one reviewee". */
  readonly kind: 'ALL' | 'ONE';
  readonly assignmentIds: readonly AssignmentId[];
}

/** Why the last submission did not happen, where the rater has to be told. */
export interface SubmitProblem {
  readonly kind: 'NOT_SAVED' | 'NOT_SUBMITTED';
  readonly failure: unknown;
}

/** A question with its section and its place in the whole form, counted from 1. */
interface Placed {
  readonly question: SurveyQuestion;
  readonly section: SurveySection;
  readonly number: number;
}

const NOBODY: Asked = { kind: 'ALL', assignmentIds: [] };

function keyOf(assignmentId: AssignmentId, questionId: QuestionId): string {
  return `${assignmentId}:${questionId}`;
}

/**
 * The form of one review session. It lives exactly as long as
 * its page. It holds the review session as loaded, each member's answers, and what
 * the rater has asked for; everything else that is shown is worked out from those by
 * `review-session.state.ts`. Saving is the single-reviewee form's engine, given every
 * member, so one save carries what changed for all the reviewees. Nothing
 * is written to the browser's storage.
 */
@Injectable()
export class ReviewSessionStore {
  private readonly api = inject(ReviewSessionApi);

  private readonly load$ = signal<Load>({ kind: 'LOADING' });
  private readonly section = signal<SectionId | null>(null);
  /** The answers the rater has been told are missing: marked from then on, while they are. */
  private readonly marked = signal<ReadonlySet<string>>(new Set());
  private readonly listed = signal<Summary | null>(null);
  /** When each member was submitted: as loaded, then from each submission's reply. */
  private readonly submittedAt = signal<ReadonlyMap<AssignmentId, IsoDateTime>>(
    new Map(),
  );
  private readonly closed = signal(false);
  private readonly stopped = signal<unknown>(null);
  private readonly tabs = signal<ReadonlyMap<QuestionId, AssignmentId>>(
    new Map(),
  );
  private readonly focus = signal<{ readonly fieldId: string } | null>(null);
  private readonly notice = signal('');
  private readonly asked = signal<Asked>(NOBODY);
  private readonly sending = signal(false);
  private readonly problem = signal<SubmitProblem | null>(null);
  private readonly done = signal(false);
  private wanted = '';
  private reading: Subscription | null = null;

  /** Exactly one at a time, so the page is never blank and never an empty form. */
  readonly status = computed(() => this.load$().kind);
  /** The failure behind a state that has no form, for its request identifier. */
  readonly failure = computed(() => {
    const load = this.load$();
    return 'failure' in load ? load.failure : null;
  });
  readonly detail = computed(() => this.open()?.detail ?? null);
  readonly currentSection = this.section.asReadonly();
  readonly summary = this.listed.asReadonly();
  /** The cycle closed while the form was open: nothing more can be saved or submitted. */
  readonly closedWhileOpen = this.closed.asReadonly();
  /** The failure of a save or a submission refused for a reason this page cannot act on, for its request identifier. */
  readonly halted = this.stopped.asReadonly();
  /**
   * A save refused every answer of a member: it was submitted elsewhere, or saved in
   * another window. The other members' answers were stored by that same save.
   * Until the form reads the review session again by itself,
   * what is on screen for that member is not what is stored.
   */
  private readonly outOfStep = computed(() =>
    (this.open()?.answers ?? []).some((member) =>
      [...member.refused().values()].some((reason) =>
        (MEMBER_REFUSAL_REASONS as readonly string[]).includes(reason),
      ),
    ),
  );
  /** This page can save no more, and says so: the answers stay on screen, and a reload shows what is stored. */
  readonly cannotSave = computed(
    () => this.stopped() !== null || this.outOfStep(),
  );
  /** The input to bring into view and focus; each request is a new value. */
  readonly toFocus = this.focus.asReadonly();
  /** What the form last had to say that changes nothing on screen. */
  readonly said = this.notice.asReadonly();
  /** The confirming dialog is open. */
  readonly confirming = signal(false);
  readonly submitting = this.sending.asReadonly();
  readonly submitProblem = this.problem.asReadonly();
  /** The form, or the confirmation once every member has been submitted in this visit. */
  readonly view = computed(() => (this.done() ? 'DONE' : 'FORM'));

  /** The members in the order of their positions, each in its condition. */
  readonly reviewees = computed<readonly Reviewee[]>(() => {
    const form = this.open();
    if (!form) {
      return [];
    }
    const submittedAt = this.submittedAt();
    const cycle = this.closed() ? 'CLOSED' : form.detail.cycle.status;
    return form.detail.members.map((member, index) => {
      const at = submittedAt.get(member.assignmentId) ?? null;
      const answers = form.answers[index];
      return {
        assignmentId: member.assignmentId,
        position: member.position as Who,
        name: member.ratee.displayName,
        raterGroupType: member.raterGroupType,
        anonymity: member.anonymity,
        condition: conditionOf(cycle, at ? 'SUBMITTED' : answers.status()),
        submittedAt: at,
        value: answers.value,
      };
    });
  });

  private readonly counts = computed(() => {
    const survey = this.detail()?.survey;
    return new Map<AssignmentId, AssignmentProgress>(
      survey
        ? this.reviewees().map((r) => [r.assignmentId, countOf(survey, r)])
        : [],
    );
  });
  /** Across the reviewees not yet submitted: required answers given, out of required. */
  readonly toGo = computed(() => {
    const survey = this.detail()?.survey;
    return survey
      ? stillToGo(survey, this.reviewees())
      : { answered: 0, required: 0 };
  });
  /** Each section's answers given across the reviewees, every one and the required ones. */
  readonly sections = computed(() => {
    const survey = this.detail()?.survey;
    return survey ? sectionsAcross(survey, this.reviewees()) : [];
  });
  readonly canSubmitAll = computed(() => {
    const survey = this.detail()?.survey;
    return !!survey && canSubmitAll(survey, this.reviewees());
  });
  /** Saving and submitting are offered: somebody can still be given an answer, and the page can still save. */
  readonly canSave = computed(
    () =>
      !this.cannotSave() &&
      !this.done() &&
      this.reviewees().some((r) => r.condition === 'EDITABLE'),
  );
  readonly saveStatus = computed<SaveStatus | null>(
    () => this.open()?.engine.status() ?? null,
  );
  /** Whom the dialog names: those who will be submitted, and those who will not. */
  readonly asking = computed(() => {
    const { assignmentIds } = this.asked();
    const reviewees = this.reviewees();
    return {
      submitting: reviewees.filter((r) =>
        assignmentIds.includes(r.assignmentId),
      ),
      waiting: reviewees.filter(
        (r) =>
          r.condition === 'EDITABLE' && !assignmentIds.includes(r.assignmentId),
      ),
    };
  });

  /** How many optional questions have no answer for those the dialog is about. */
  readonly optionalLeft = computed(() => {
    const survey = this.detail()?.survey;
    const submitting = this.asking().submitting;
    return survey && submitting.length > 0
      ? optionalGapsOf(survey, submitting).length
      : 0;
  });

  private readonly questions = computed(() => {
    const sections = this.detail()?.survey.sections ?? [];
    let number = 0;
    return new Map(
      sections.flatMap((section) =>
        section.questions.map((question): [QuestionId, Placed] => {
          number += 1;
          return [question.id, { question, section, number }];
        }),
      ),
    );
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.reading?.unsubscribe();
      const engine = this.open()?.engine;
      // What is not yet sent goes once more as the page is left; its answer is not
      // waited for. Saving before the page is left is the leaving guard's.
      engine?.finish().catch(() => undefined);
      engine?.stop();
    });
  }

  /** Opens the review session the address names. */
  load(reviewSessionId: string): void {
    this.reading?.unsubscribe();
    this.open()?.engine.stop();
    this.wanted = reviewSessionId;
    this.marked.set(new Set());
    this.listed.set(null);
    this.closed.set(false);
    this.stopped.set(null);
    this.tabs.set(new Map());
    this.focus.set(null);
    this.notice.set('');
    this.asked.set(NOBODY);
    this.confirming.set(false);
    this.sending.set(false);
    this.problem.set(null);
    this.done.set(false);
    if (!isId<ReviewSessionId>(reviewSessionId)) {
      // An address that names nothing well formed names no review session.
      this.load$.set({ kind: 'NOT_FOUND' });
      return;
    }
    this.load$.set({ kind: 'LOADING' });
    this.reading = this.api.open(reviewSessionId).subscribe({
      next: (detail) => this.opened(detail),
      error: (failure: unknown) => this.load$.set(this.notOpened(failure)),
    });
  }

  /** "Try again", after a load that failed. */
  tryAgain(): void {
    this.load(this.wanted);
  }

  /** The value on screen for one reviewee and one question. */
  value(assignmentId: AssignmentId, questionId: QuestionId): AnswerValue {
    return this.answersOf(assignmentId)?.value(questionId) ?? NO_ANSWER;
  }

  /** A reviewee's counts, of every answer and of required ones, from what is on screen. */
  count(assignmentId: AssignmentId): AssignmentProgress {
    return (
      this.counts().get(assignmentId) ?? {
        answered: 0,
        required: 0,
        answeredCount: 0,
        questionCount: 0,
        sections: [],
      }
    );
  }

  /** The number a question has in the whole form. */
  numberOf(questionId: QuestionId): number {
    return this.questions().get(questionId)?.number ?? 0;
  }

  /** Whether this reviewee can still be given an answer on this page. */
  canAnswer(assignmentId: AssignmentId): boolean {
    return (
      !this.cannotSave() &&
      this.reviewees().some(
        (r) => r.assignmentId === assignmentId && r.condition === 'EDITABLE',
      )
    );
  }

  /** The rater has given, changed or cleared one reviewee's answer to one question. */
  answer(
    assignmentId: AssignmentId,
    questionId: QuestionId,
    value: AnswerValue,
  ): void {
    const answers = this.answersOf(assignmentId);
    if (!answers || !this.canAnswer(assignmentId)) {
      return;
    }
    answers.set(questionId, value);
    this.open()?.engine.changed();
    // A list that names an answer since given would no longer be true.
    this.listed.set(null);
    this.notice.set('');
    this.problem.set(null);
  }

  /** The rater has been told this answer is missing, and it still is. */
  needs(assignmentId: AssignmentId, questionId: QuestionId): boolean {
    const question = this.questions().get(questionId)?.question;
    return (
      !!question &&
      this.marked().has(keyOf(assignmentId, questionId)) &&
      this.canAnswer(assignmentId) &&
      !isAnswered(question, this.value(assignmentId, questionId))
    );
  }

  /**
   * A move between sections. It is never refused. Moving on from a
   * section in which required answers are missing lists them.
   */
  goTo(sectionId: SectionId): void {
    const survey = this.detail()?.survey;
    if (!survey) {
      return;
    }
    const from = survey.sections.findIndex((s) => s.id === this.section());
    const to = survey.sections.findIndex((s) => s.id === sectionId);
    if (to < 0) {
      return;
    }
    this.section.set(sectionId);
    this.listed.set(null);
    if (survey.displayMode === 'SEQUENTIAL' && from >= 0 && to > from) {
      // Required first, then the optional questions left without an answer.
      const left = survey.sections[from];
      const within = { sectionId: left.id };
      const gaps = gapsOf(survey, this.reviewees(), within);
      const optional = optionalGapsOf(survey, this.reviewees(), within);
      this.list(
        gaps,
        unansweredTitle(
          gaps.length > 0 ? missingIn(gaps.length, left.name) : '',
          optional.length > 0
            ? optionalNoAnswer(
                optional.length,
                gaps.length > 0 ? undefined : left.name,
              )
            : '',
        ),
        optional,
      );
    }
  }

  /**
   * "Show unanswered questions" in the dialog: the dialog closes and the optional
   * questions without an answer for those it was about are listed, with links.
   */
  showUnanswered(): void {
    const survey = this.detail()?.survey;
    if (!survey || this.sending()) {
      return;
    }
    this.confirming.set(false);
    const optional = optionalGapsOf(survey, this.asking().submitting);
    this.list([], optionalNoAnswer(optional.length), optional);
  }

  /** The reviewee whose comment box is shown for a text question: the first, until another is chosen. */
  commentFor(questionId: QuestionId): AssignmentId | undefined {
    return this.tabs().get(questionId) ?? this.reviewees()[0]?.assignmentId;
  }

  showComment(questionId: QuestionId, assignmentId: AssignmentId): void {
    this.tabs.update((tabs) => new Map(tabs).set(questionId, assignmentId));
  }

  /** Shows the section of one reviewee's input, and asks the page to focus it. */
  showAnswer(fieldId: string): void {
    const named = parseFieldId(fieldId);
    const found = named ? this.questions().get(named.questionId) : undefined;
    if (!named || !found) {
      return;
    }
    this.section.set(found.section.id);
    if (found.question.type === 'TEXT') {
      this.showComment(named.questionId, named.assignmentId);
    }
    this.focus.set({ fieldId });
  }

  /**
   * A reviewee's entry in the band was pressed: their first unanswered required
   * question is shown and focused, or the form says that none is missing.
   */
  goToGapOf(assignmentId: AssignmentId): void {
    const survey = this.detail()?.survey;
    const reviewee = this.reviewees().find(
      (r) => r.assignmentId === assignmentId,
    );
    if (!survey || !reviewee) {
      return;
    }
    const gap = firstGap(survey, reviewee);
    if (gap && !this.cannotSave()) {
      this.notice.set('');
      this.showAnswer(fieldIdOf(assignmentId, gap.question.id));
    } else {
      this.notice.set(
        reviewee.condition === 'CLOSED_NOT_SUBMITTED'
          ? REVIEW_SESSION.notCounted
          : everyAnswerIn(reviewee.name),
      );
    }
  }

  /** "Try again now", after a save that failed for a reason that may pass. */
  tryAgainNow(): void {
    this.open()?.engine.tryAgainNow();
  }

  /**
   * "Submit feedback" was activated. While a reviewee not yet submitted lacks a
   * required answer nothing is sent: what is missing is listed by reviewee. Otherwise the dialog asks.
   */
  pressSubmitAll(): void {
    const waiting = this.reviewees().filter((r) => r.condition === 'EDITABLE');
    this.ask({
      kind: 'ALL',
      assignmentIds: waiting.map((r) => r.assignmentId),
    });
  }

  /** "Submit for one reviewee": the same, for the one named. */
  pressSubmitOne(assignmentId: AssignmentId): void {
    this.ask({ kind: 'ONE', assignmentIds: [assignmentId] });
  }

  /**
   * The rater confirmed in the dialog. Every unsaved change
   * is saved first and confirmed by the server; only then is the submission sent, with
   * the counters that save returned. One request at a time.
   */
  async confirmSubmit(): Promise<void> {
    const form = this.open();
    const asked = this.asked();
    if (!form || this.sending() || asked.assignmentIds.length === 0) {
      return;
    }
    this.sending.set(true);
    this.problem.set(null);
    try {
      await form.engine.finish();
    } catch (failure) {
      this.sending.set(false);
      this.confirming.set(false);
      // Where the refusal itself changed the page, the page already says why.
      if (this.canSave()) {
        this.problem.set({ kind: 'NOT_SAVED', failure });
      }
      return;
    }
    try {
      this.submitted(form, await this.send(form, asked));
    } catch (failure) {
      this.notSubmitted(form, failure);
    }
  }

  /** The route for one reviewee, the route for all, each member with the counter its last save returned. */
  private send(
    form: OpenForm,
    asked: Asked,
  ): Promise<SubmitReviewSessionResult> {
    const members = asked.assignmentIds.map((assignmentId) => ({
      assignmentId,
      saveCounter: this.answersOf(assignmentId)?.saveCounter() ?? 0,
    }));
    return firstValueFrom(
      asked.kind === 'ALL'
        ? this.api.submitAll(form.detail.id, { members })
        : this.api.submitMember(form.detail.id, members[0].assignmentId, {
            saveCounter: members[0].saveCounter,
          }),
    );
  }

  /** Each member the reply names is now submitted, with its time. */
  private submitted(form: OpenForm, result: SubmitReviewSessionResult): void {
    this.sending.set(false);
    this.confirming.set(false);
    this.submittedAt.update(
      (held) =>
        new Map([
          ...held,
          ...result.submissions.map((s): [AssignmentId, IsoDateTime] => [
            s.assignmentId,
            s.submittedAt,
          ]),
        ]),
    );
    if (result.state === 'SUBMITTED') {
      form.engine.stop();
      this.done.set(true);
    } else {
      this.notice.set(
        submittedFor(namesInWords(this.asking().submitting.map((r) => r.name))),
      );
    }
  }

  /** A submission that failed or was refused: nobody is submitted. */
  private notSubmitted(form: OpenForm, failure: unknown): void {
    this.sending.set(false);
    if (mayPass(failure)) {
      // The dialog stays and says so; nothing is sent again until the rater presses.
      this.problem.set({ kind: 'NOT_SUBMITTED', failure });
      return;
    }
    this.confirming.set(false);
    if (!this.listNamed(failure)) {
      form.engine.stop();
      this.refused(failure);
    }
  }

  private open(): OpenForm | null {
    const load = this.load$();
    return load.kind === 'READY' ? load.form : null;
  }

  private answersOf(assignmentId: AssignmentId): MemberAnswers | undefined {
    return this.open()?.answers.find((a) => a.assignmentId === assignmentId);
  }

  private opened(detail: ReviewSessionDetail): void {
    const answers = detail.members.map(
      (member) =>
        new MemberAnswers(
          member.assignmentId,
          member.answers,
          member.saveCounter,
          member.status,
        ),
    );
    const engine = new SaveEngine(
      answers,
      { save: (request) => this.api.save(detail.id, request) },
      (failure) => this.refused(failure),
    );
    this.submittedAt.set(
      new Map(
        detail.members.flatMap((member): [AssignmentId, IsoDateTime][] =>
          member.submittedAt ? [[member.assignmentId, member.submittedAt]] : [],
        ),
      ),
    );
    this.section.set(detail.survey.sections[0]?.id ?? null);
    this.load$.set({ kind: 'READY', form: { detail, answers, engine } });
  }

  private notOpened(failure: unknown): Load {
    switch (modeAfter(failure, 'OPENING')) {
      case 'NOT_FOUND':
        return { kind: 'NOT_FOUND' };
      case 'CANNOT_BE_SHOWN':
        return { kind: 'CANNOT_BE_SHOWN', failure };
      default:
        return { kind: 'FAILED', failure };
    }
  }

  /** A save or a submission was refused for a reason that will not pass: the page acts on its code. */
  private refused(failure: unknown): void {
    switch (modeAfter(failure, 'EDITING')) {
      case 'NOT_FOUND':
        this.load$.set({ kind: 'NOT_FOUND' });
        break;
      case 'CLOSED_WHILE_EDITING':
        // What was entered stays on screen and is never sent again.
        this.closed.set(true);
        break;
      default:
        this.stopped.set(failure);
    }
  }

  private ask(asked: Asked): void {
    const survey = this.detail()?.survey;
    if (!survey || !this.canSave() || this.sending()) {
      return;
    }
    this.problem.set(null);
    this.notice.set('');
    const reviewees = this.reviewees();
    const gaps =
      asked.kind === 'ALL'
        ? gapsOf(survey, reviewees)
        : gapsOf(survey, reviewees, { assignmentId: asked.assignmentIds[0] });
    if (gaps.length > 0) {
      // Required first, then the optional questions without an answer, with links.
      const optional = optionalGapsOf(survey, reviewees, {
        assignmentIds: asked.assignmentIds,
      });
      this.list(
        gaps,
        unansweredTitle(
          asked.kind === 'ALL'
            ? stillMissing(gaps.length)
            : missingFor(gaps.length, gaps[0].reviewee.name),
          optional.length > 0 ? optionalNoAnswer(optional.length) : '',
        ),
        optional,
      );
      return;
    }
    this.listed.set(null);
    this.asked.set(asked);
    this.confirming.set(asked.assignmentIds.length > 0);
  }

  /** Marks and lists the answers a refused submission names. False where it names none. */
  private listNamed(failure: unknown): boolean {
    const survey = this.detail()?.survey;
    if (!survey || !(failure instanceof ApiFailure)) {
      return false;
    }
    const needed = failure.detailsFor('ASSIGNMENT_ANSWERS_NEEDED');
    const notComplete = failure.detailsFor('REVIEW_SESSION_NOT_COMPLETE');
    const notValid = failure.detailsFor('ASSIGNMENT_ANSWERS_NOT_VALID');
    const named = new Set([
      ...[
        ...(needed ? [needed.assignment] : []),
        ...(notComplete?.assignments ?? []),
      ].flatMap(({ assignmentId, questionIds }) =>
        questionIds.map((questionId) => keyOf(assignmentId, questionId)),
      ),
      ...(notValid?.answers ?? []).map((a) =>
        keyOf(a.assignmentId, a.questionId),
      ),
    ]);
    // In published order and, within a question, in the order of the reviewees.
    const entries = [...this.questions().values()].flatMap(
      ({ question, section, number }) =>
        this.reviewees()
          .filter((r) => named.has(keyOf(r.assignmentId, question.id)))
          .map((reviewee): Gap => ({ section, question, number, reviewee })),
    );
    this.list(
      entries,
      notValid ? ANSWERS_DO_NOT_FIT : stillMissing(entries.length),
    );
    return entries.length > 0;
  }

  /** Lists the missing required answers, marking each, then any optional ones, which are never marked. */
  private list(
    gaps: readonly Gap[],
    heading: string,
    optional: readonly OptionalGap[] = [],
  ): void {
    if (gaps.length === 0 && optional.length === 0) {
      this.listed.set(null);
      return;
    }
    this.marked.update(
      (marked) =>
        new Set([
          ...marked,
          ...gaps.map((g) => keyOf(g.reviewee.assignmentId, g.question.id)),
        ]),
    );
    this.listed.set({
      heading,
      errors: [
        ...gaps.map((gap) => ({
          fieldId: fieldIdOf(gap.reviewee.assignmentId, gap.question.id),
          message: gapEntry(gap.number, gap.reviewee.name),
        })),
        ...optional.map((gap) => ({
          fieldId: fieldIdOf(gap.lacking[0].assignmentId, gap.question.id),
          message: optionalGapEntry(
            gap.number,
            namesInWords(gap.lacking.map((r) => r.name)),
          ),
        })),
      ],
    });
  }
}
