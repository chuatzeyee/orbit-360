import { DOCUMENT, Location } from '@angular/common';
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
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { CommentCheckContext } from '../form/question/comment-check-context';
import { AnswerNoticeComponent } from '../../data-protection/answer-notice.component';
import { RouterLink } from '@angular/router';
import type { SectionId, SurveySection } from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';
import { SurveyImagesComponent } from '../../../shared/ui/survey-images/survey-images.component';
import { picturesByItem } from '../../../shared/ui/survey-images/pictures-by-item';
import {
  CalloutComponent,
  type CalloutTone,
  IconComponent,
  IllustrationComponent,
  SkeletonComponent,
  formatDateOnly,
  formatDateTime,
} from '../../../shared/ui';
import { MY_SURVEYS_ADDRESS } from '../addresses';
import { NoFormComponent } from '../assignment/no-form.component';
import { bringToTop } from '../form/bring-to-top';
import { MissingSummaryComponent } from '../form/missing-summary.component';
import {
  SectionFootComponent,
  type SectionRef,
} from '../form/section-foot.component';
import { SectionNavComponent } from '../form/section-nav.component';
import { SessionBarComponent } from '../form/session-bar.component';
import { AlertComponent } from '../stand-ins/alert.component';
import { SaveStatusComponent } from '../stand-ins/save-status.component';
import { howShown, outOf } from '../stand-ins/words';
import {
  FORM,
  MY_SURVEYS,
  TRY_AGAIN,
  dueLine,
  notSavedNote,
  quote,
  submittedAndFinal,
  tryAgainOrQuote,
  visibility,
} from '../words';
import { InstrumentQuestionBlockComponent } from './instrument-question-block.component';
import { QuestionBlockComponent } from './question-block.component';
import { ReviewSessionDoneComponent } from './review-session-done.component';
import { gapsOf } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';
import { RevieweeBandComponent } from './reviewee-band.component';
import { RevieweeRelationshipsComponent } from './reviewee-relationships.component';
import { ReviewSubmitBoxComponent } from './submit-box.component';
import { ReviewSubmitDialogComponent } from './submit-dialog.component';
import {
  REVIEW_SESSION,
  feedbackFor,
  footNote,
  sectionOf,
} from './words';

// Room between the session bar and a control that takes focus.
const CLEAR_OF_THE_BAND = 16;
// How far the sticky session bar stands from the top of the window.
const BAR_TOP = 12;

function sectionHeadingId(sectionId: SectionId): string {
  return `section-${sectionId}`;
}

/**
 * The page of one review session: the form on which
 * each question is answered once for every reviewee, the read-only view of what was
 * submitted, the confirmation, or the state that says why there is no form. It shows
 * exactly one of them, so it is never blank and never an empty form.
 *
 * The page is a margin (sections, save status, submitting) and a sheet. The sheet is
 * the container every part of the form lays itself out in: columns, rows on a tablet
 * and rows on a phone are one document in one order.
 */
@Component({
  selector: 'app-review-session-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnswerNoticeComponent,
    AlertComponent,
    CalloutComponent,
    IconComponent,
    IllustrationComponent,
    InstrumentQuestionBlockComponent,
    MissingSummaryComponent,
    NoFormComponent,
    QuestionBlockComponent,
    ReviewSessionDoneComponent,
    ReviewSubmitBoxComponent,
    ReviewSubmitDialogComponent,
    RevieweeBandComponent,
    RevieweeRelationshipsComponent,
    RouterLink,
    SaveStatusComponent,
    SectionFootComponent,
    SectionNavComponent,
    SessionBarComponent,
    SkeletonComponent,
    SurveyImagesComponent,
  ],
  providers: [ReviewSessionStore],
  styleUrls: ['../form/form-page.scss', './review-session.page.scss'],
  templateUrl: './review-session.page.html',
})
export class ReviewSessionPage {
  /** The review session the address names. */
  readonly reviewSessionId = input.required<string>();

  protected readonly store = inject(ReviewSessionStore);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly band = viewChild(SessionBarComponent, {
    read: ElementRef<HTMLElement>,
  });
  private readonly notice = viewChild('notice', {
    read: ElementRef<HTMLElement>,
  });
  private readonly summaryBox = viewChild(MissingSummaryComponent, {
    read: ElementRef<HTMLElement>,
  });

  protected readonly words = REVIEW_SESSION;
  protected readonly form = FORM;
  protected readonly mySurveys = MY_SURVEYS_ADDRESS;
  protected readonly mySurveysWords = MY_SURVEYS.title;
  protected readonly tryAgain = TRY_AGAIN;
  protected readonly headingId = sectionHeadingId;
  protected readonly sectionOf = sectionOf;

  private readonly requestId = computed(() => {
    const failure = this.store.failure() ?? this.store.halted();
    return failure instanceof ApiFailure ? failure.requestId : null;
  });
  protected readonly failedNext = computed(() =>
    tryAgainOrQuote(this.requestId()),
  );
  protected readonly cannotBeShownNext = computed(() =>
    quote(this.requestId()),
  );
  protected readonly cannotSaveNext = computed(() =>
    [FORM.cannotSaveNext, quote(this.requestId())].filter(Boolean).join(' '),
  );

  protected readonly heading = computed(() =>
    feedbackFor(this.store.reviewees().length),
  );
  protected readonly overline = computed(() =>
    this.store.detail()?.cycle.name ?? '',
  );
  /** Questions answered out of every question, required or optional, across every reviewee: the session bar's line. */
  protected readonly progress = computed(() =>
    this.store.reviewees().reduce(
      (all, reviewee) => {
        const count = this.store.count(reviewee.assignmentId);
        return {
          answeredCount: all.answeredCount + count.answeredCount,
          questionCount: all.questionCount + count.questionCount,
        };
      },
      { answeredCount: 0, questionCount: 0 },
    ),
  );
  /** "10 of 42 answered", beside the list of sections. */
  protected readonly answered = computed(() => {
    const { answeredCount, questionCount } = this.progress();
    return questionCount > 0
      ? `${outOf(answeredCount, questionCount)} answered`
      : '';
  });
  /** The visibility chip, where every reviewee is in the same relationship; null where they differ. */
  protected readonly seenAs = computed(() => {
    const reviewees = this.store.reviewees();
    const [first] = reviewees;
    if (!first || reviewees.some((r) => r.raterGroupType !== first.raterGroupType)) {
      return null;
    }
    return {
      words: visibility(first.raterGroupType, first.anonymity.isAnonymous),
      named: !first.anonymity.isAnonymous,
    };
  });
  /** How answers are shown, once for each relationship among the reviewees, under the sections. */
  protected readonly notes = computed(() => {
    const seen = new Map<string, { heading: string; text: string; tone: CalloutTone }>();
    for (const { raterGroupType, anonymity } of this.store.reviewees()) {
      const heading = visibility(raterGroupType, anonymity.isAnonymous);
      if (!seen.has(heading)) {
        seen.set(heading, {
          heading,
          text: howShown(raterGroupType, anonymity),
          tone: anonymity.isAnonymous ? 'anonymity' : 'info',
        });
      }
    }
    return [...seen.values()];
  });
  /** Whether every reviewee is submitted, which the line under the cycle's name then says. */
  protected readonly allSent = computed(() =>
    this.store.reviewees().every((reviewee) => reviewee.condition === 'SUBMITTED'),
  );
  /** Under the cycle's name: when it is due, that it has closed, or when the last of it was submitted. */
  protected readonly when = computed(() => {
    const detail = this.store.detail();
    if (!detail) {
      return '';
    }
    const reviewees = this.store.reviewees();
    if (this.allSent()) {
      const last = reviewees
        .map((reviewee) => reviewee.submittedAt)
        .filter((at) => at !== null)
        .sort()
        .at(-1);
      return last ? submittedAndFinal(formatDateTime(last)) : '';
    }
    return detail.cycle.status === 'ACTIVE' && !this.store.closedWhileOpen()
      ? dueLine(formatDateOnly(detail.cycle.dueDate), detail.isOverdue)
      : FORM.cycleClosed;
  });

  protected readonly sections = computed(
    () => this.store.detail()?.survey.sections ?? [],
  );
  /** The survey's current pictures, by section and by question. */
  protected readonly pictures = computed(() =>
    picturesByItem(this.store.detail()?.images ?? []),
  );
  /** One section at a time where the version says so and has more than one. */
  private readonly oneAtATime = computed(
    () =>
      this.store.detail()?.survey.displayMode === 'SEQUENTIAL' &&
      this.sections().length > 1,
  );
  protected readonly shown = computed<readonly SurveySection[]>(() => {
    const current = this.store.currentSection();
    return this.oneAtATime()
      ? this.sections().filter((section) => section.id === current)
      : this.sections();
  });
  /** The moves at the foot of the section in view; null where the form has none. */
  protected readonly moves = computed(() => {
    if (!this.oneAtATime()) {
      return null;
    }
    const sections = this.sections();
    const at = sections.findIndex(
      (section) => section.id === this.store.currentSection(),
    );
    const ref = (section: SurveySection | undefined): SectionRef | null =>
      section ? { id: section.id, name: section.name } : null;
    return { previous: ref(sections[at - 1]), next: ref(sections[at + 1]) };
  });
  /** At the foot of the section in view: what is still missing in it, and where the first gap is. */
  protected readonly footNote = computed(() => {
    const survey = this.store.detail()?.survey;
    const sectionId = this.store.currentSection();
    if (!survey || !sectionId) {
      return '';
    }
    const gaps = gapsOf(survey, this.store.reviewees(), { sectionId });
    return gaps.length > 0
      ? footNote(gaps.length, gaps[0].number, gaps[0].reviewee.name)
      : '';
  });

  /** The form's own sentence under the save status: what is not saved. */
  protected readonly saveNote = computed(() => {
    const status = this.store.saveStatus();
    return status?.state === 'NOT_SAVED'
      ? notSavedNote(status.notSaved)
      : '';
  });

  constructor() {
    // What the comment check may know: names this form already shows, held in memory.
    const check = inject(CommentCheckContext).held;
    effect(() => {
      const detail = this.store.detail();
      check.set(
        detail
          ? {
              revieweeNames: detail.members.map(({ ratee }) => ratee.displayName),
              // ponytail: one flag a form; in a session any anonymous member makes the check careful for all
              anonymous: detail.members.some(({ anonymity }) => anonymity.isAnonymous),
              questionnaireWords: detail.survey.sections.flatMap((section) => [
                section.name,
                ...section.questions.map(({ category }) => category),
              ]),
            }
          : null,
      );
    });
    inject(DestroyRef).onDestroy(() => check.set(null));

    effect(() => {
      const reviewSessionId = this.reviewSessionId();
      untracked(() => this.store.load(reviewSessionId));
    });
    // An input the form was asked to show takes focus once its section is drawn.
    effect(() => {
      const target = this.store.toFocus();
      if (target) {
        this.focusWhenDrawn(() => this.inputAt(target.fieldId));
      }
    });
    // A notice that the form has stopped is brought into view where the rater is working.
    effect(() => {
      this.notice()?.nativeElement.scrollIntoView?.({ block: 'center' });
    });
    this.keepFocusClearOfTheBand();
  }

  /**
   * A move between sections: the section is shown and brought to the top of the
   * window, and its heading takes focus. Where the move left answers missing, the list
   * of them above the section is brought to the top instead; it has taken focus itself.
   */
  protected show(sectionId: SectionId): void {
    this.store.goTo(sectionId);
    afterNextRender(
      () => {
        const reminder = this.summaryBox()?.nativeElement;
        if (reminder) {
          bringToTop(reminder, null);
          return;
        }
        const heading = this.document.getElementById(sectionHeadingId(sectionId));
        bringToTop(heading?.closest('section') ?? heading, heading);
      },
      { injector: this.injector },
    );
  }

  /** The control an `id` of the form leads to: the input itself, or the first inside what carries the `id`. */
  private inputAt(fieldId: string): HTMLElement | null {
    const named = this.document.getElementById(fieldId);
    if (!named || named.matches('input, textarea')) {
      return named;
    }
    return (
      named.querySelector<HTMLElement>('input:checked, textarea') ??
      named.querySelector<HTMLElement>('input')
    );
  }

  private focusWhenDrawn(target: () => HTMLElement | null): void {
    afterNextRender(() => target()?.focus(), { injector: this.injector });
  }

  /**
   * The session bar, which holds the band, stays in view, and its height changes with
   * the number of reviewees and the width, so the room kept above a focused control is
   * the bar's measured height and its distance from the top. It is given back when the page is left.
   */
  private keepFocusClearOfTheBand(): void {
    const root = this.document.documentElement;
    const measured =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(([band]) => {
            root.style.scrollPaddingTop = `${Math.ceil(band.contentRect.height) + BAR_TOP + CLEAR_OF_THE_BAND}px`;
          });
    effect((whenGone) => {
      const band = this.band()?.nativeElement;
      if (band && measured) {
        measured.observe(band);
        whenGone(() => measured.unobserve(band));
      }
    });
    inject(DestroyRef).onDestroy(() => {
      measured?.disconnect();
      root.style.scrollPaddingTop = '';
    });
  }

  private readonly location = inject(Location);

  /** The way back from the notice: to the page the person came from, with nothing recorded. */
  protected leaveNotice(): void {
    this.location.back();
  }
}
