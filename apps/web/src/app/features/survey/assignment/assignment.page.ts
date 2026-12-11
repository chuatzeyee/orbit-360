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
  AvatarComponent,
  IconComponent,
  IllustrationComponent,
  SkeletonComponent,
  StatusComponent,
} from '../../../shared/ui';
import { MY_SURVEYS_ADDRESS } from '../addresses';
import { bringToTop } from '../form/bring-to-top';
import { MissingSummaryComponent } from '../form/missing-summary.component';
import { QuestionComponent } from '../form/question/question.component';
import {
  SectionFootComponent,
  type SectionRef,
} from '../form/section-foot.component';
import { SectionNavComponent } from '../form/section-nav.component';
import { SessionBarComponent } from '../form/session-bar.component';
import { SubmitBoxComponent } from '../form/submit-box.component';
import { SubmitDialogComponent } from '../form/submit-dialog.component';
import { AlertComponent } from '../stand-ins/alert.component';
import { SaveStatusComponent } from '../stand-ins/save-status.component';
import { howShown, outOf, whoSeesAComment } from '../stand-ins/words';
import {
  FORM,
  MY_SURVEYS,
  TRY_AGAIN,
  formTitle,
  notSavedNote,
  quote,
  submitQuestion,
  tryAgainOrQuote,
  visibility,
} from '../words';
import { AssignmentFormStore } from './assignment-form.store';
import { AssignmentHeadComponent } from './assignment-head.component';
import { NoFormComponent } from './no-form.component';

// Room above a control that takes focus, so that it is never under the line that
// stays in view at a narrow width.
const ROOM_ABOVE_FOCUS = '5rem';

function sectionHeadingId(sectionId: SectionId): string {
  return `section-${sectionId}`;
}

/**
 * The page of one assignment: the form for one
 * ratee, the read-only view of a submitted one, or the state that says why there is
 * neither. It shows exactly one of them, chosen by the mode, so it is never blank. There is no control for saving a draft: the save status stands in its
 * place.
 */
@Component({
  selector: 'app-assignment-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnswerNoticeComponent,
    AlertComponent,
    AssignmentHeadComponent,
    AvatarComponent,
    IconComponent,
    IllustrationComponent,
    SessionBarComponent,
    StatusComponent,
    MissingSummaryComponent,
    NoFormComponent,
    QuestionComponent,
    RouterLink,
    SaveStatusComponent,
    SectionFootComponent,
    SectionNavComponent,
    SkeletonComponent,
    SubmitBoxComponent,
    SubmitDialogComponent,
    SurveyImagesComponent,
  ],
  providers: [AssignmentFormStore],
  styleUrl: '../form/form-page.scss',
  templateUrl: './assignment.page.html',
})
export class AssignmentPage {
  /** The assignment the address names. */
  readonly assignmentId = input.required<string>();

  protected readonly store = inject(AssignmentFormStore);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly notice = viewChild('notice', {
    read: ElementRef<HTMLElement>,
  });
  private readonly summaryBox = viewChild(MissingSummaryComponent, {
    read: ElementRef<HTMLElement>,
  });

  protected readonly words = FORM;
  protected readonly mySurveys = MY_SURVEYS_ADDRESS;
  protected readonly mySurveysWords = MY_SURVEYS.title;
  protected readonly tryAgain = TRY_AGAIN;
  protected readonly headingId = sectionHeadingId;

  private readonly requestId = computed(() => {
    const failure = this.store.failure() ?? this.store.halted();
    return failure instanceof ApiFailure ? failure.requestId : null;
  });
  protected readonly failedNext = computed(() =>
    tryAgainOrQuote(this.requestId()),
  );
  protected readonly cannotBeShownNext = computed(() =>
    [FORM.cannotBeShownNext, quote(this.requestId())].filter(Boolean).join(' '),
  );
  protected readonly cannotSaveNext = computed(() =>
    [FORM.cannotSaveNext, quote(this.requestId())].filter(Boolean).join(' '),
  );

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
    const sections = this.sections();
    const current = this.store.currentSection();
    return this.oneAtATime()
      ? sections.filter((section) => section.id === current)
      : sections;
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

  protected readonly self = computed(
    () => this.store.detail()?.raterGroupType === 'SELF',
  );
  /** The session bar's title: whom the feedback is for, or that it is the self-assessment. */
  protected readonly title = computed(() => {
    const detail = this.store.detail();
    return detail ? formTitle(detail.ratee.displayName, this.self()) : '';
  });
  /** The visibility chip, in the relationship's words. */
  protected readonly seenAs = computed(() => {
    const detail = this.store.detail();
    return detail
      ? visibility(detail.raterGroupType, detail.anonymity.isAnonymous)
      : '';
  });
  /** "4 of 111" under the person in the bar: every question answered, required or optional; '' where there is none. */
  protected readonly count = computed(() => {
    const { answeredCount, questionCount } = this.store.progress();
    return questionCount > 0 ? outOf(answeredCount, questionCount) : '';
  });
  /** "4 of 10 answered", beside the list of sections. */
  protected readonly answered = computed(() => {
    const count = this.count();
    return count ? `${count} answered` : '';
  });
  protected readonly whoSees = computed(() => {
    const detail = this.store.detail();
    return detail
      ? whoSeesAComment(
          detail.raterGroupType,
          detail.anonymity,
          detail.ratee.displayName,
        )
      : '';
  });
  protected readonly how = computed(() => {
    const detail = this.store.detail();
    return detail ? howShown(detail.raterGroupType, detail.anonymity) : '';
  });
  protected readonly question = computed(() => {
    const detail = this.store.detail();
    return detail ? submitQuestion(detail.ratee.displayName, this.self()) : '';
  });

  /** The form's own sentence under the save status: what is not saved. */
  protected readonly saveNote = computed(() => {
    const status = this.store.saveStatus();
    return status?.state === 'NOT_SAVED'
      ? notSavedNote(status.notSaved)
      : '';
  });
  protected readonly submitProblem = computed(() =>
    this.store.submitProblem() === 'NOT_SAVED'
      ? `${FORM.notSavedSoNotSubmitted} ${FORM.notSavedSoNotSubmittedNext}`
      : '',
  );
  /** Saving and submitting are offered while the form can be filled in and can still save. */
  protected readonly canSave = computed(
    () => this.store.mode() === 'EDITABLE',
  );

  constructor() {
    // What the comment check may know: names this form already shows, held in memory.
    const check = inject(CommentCheckContext).held;
    effect(() => {
      const detail = this.store.detail();
      check.set(
        detail
          ? {
              revieweeNames: [detail.ratee.displayName],
              // ponytail: one flag a form; in a session any anonymous member makes the check careful for all
              anonymous: detail.anonymity.isAnonymous,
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
      const assignmentId = this.assignmentId();
      untracked(() => this.store.load(assignmentId));
    });
    // A notice that the form has stopped is brought into view where the rater is working.
    effect(() => {
      this.notice()?.nativeElement.scrollIntoView?.({ block: 'center' });
    });
    const root = this.document.documentElement;
    root.style.scrollPaddingTop = ROOM_ABOVE_FOCUS;
    inject(DestroyRef).onDestroy(() => (root.style.scrollPaddingTop = ''));
  }

  /**
   * A move between sections: the section is shown and brought to the top of the
   * window, and its heading takes focus. Where the move left questions without an
   * answer, the reminder above the section is brought to the top instead; it has
   * taken focus itself.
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

  /** A link of the summary was followed: its question's section is shown, then its control takes focus. */
  protected showQuestion(fieldId: string): void {
    const section = this.sections().find((candidate) =>
      candidate.questions.some((question) => fieldId.endsWith(question.id)),
    );
    if (section) {
      this.store.showSectionOf(section.id);
    }
    this.focusWhenDrawn(() => {
      const frame = this.document.getElementById(fieldId);
      return (
        frame?.querySelector<HTMLElement>('input:checked, textarea') ??
        frame?.querySelector<HTMLElement>('input') ??
        null
      );
    });
  }

  private focusWhenDrawn(target: () => HTMLElement | null): void {
    afterNextRender(() => target()?.focus(), { injector: this.injector });
  }

  private readonly location = inject(Location);

  /** The way back from the notice: to the page the person came from, with nothing recorded. */
  protected leaveNotice(): void {
    this.location.back();
  }
}
