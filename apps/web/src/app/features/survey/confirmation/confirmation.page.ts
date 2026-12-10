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
import { Router, RouterLink } from '@angular/router';
import {
  type AssignmentId,
  type AssignmentSummary,
  type LandingEntry,
  type LandingPage,
  isId,
} from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import {
  AvatarComponent,
  CardComponent,
  GroupChipComponent,
  IconComponent,
  IllustrationComponent,
  SkeletonComponent,
  formatDateOnly,
  formatDateTime,
} from '../../../shared/ui';
import { MY_SURVEYS_ADDRESS, formAddress } from '../addresses';
import { NoFormComponent } from '../assignment/no-form.component';
import { AssignmentsApi } from '../data/assignments.api';
import { type FormMode, modeAfter } from '../form/form-mode';
import { factsOf, stillToDo } from '../landing/landing-sentence';
import { reviewSessionAddress } from '../review-session/review-session.api';
import { sessionAction } from '../review-session/words';
import { AlertComponent } from '../stand-ins/alert.component';
import { NextStepsComponent } from './next-steps.component';
import { type StillToDo, SubmittedHeroComponent } from './submitted-hero.component';
import { outOf } from '../stand-ins/words';
import {
  BACK_TO_MY_SURVEYS,
  CONFIRMATION,
  FORM,
  READ_WHAT_YOU_SENT,
  TRY_AGAIN,
  entryAction,
  entryTitle,
  groupOf,
  nextAssignment,
  nextReviewSession,
  quote,
  relationshipChip,
  requiredAnswers,
  submittedAndFinal,
  submittedSentence,
  thingsLeft,
  tryAgainOrQuote,
} from '../words';

type State =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'SUBMITTED'; readonly assignment: AssignmentSummary }
  | {
      readonly kind: 'NONE';
      readonly mode: FormMode;
      readonly failure: unknown;
    };

/** The first thing still to do, as the hero says it: the form for one ratee, or the for a review session. */
function nextOf(entry: LandingEntry): NonNullable<StillToDo['next']> {
  const due = formatDateOnly(factsOf(entry).cycle.dueDate);
  switch (entry.kind) {
    case 'ASSIGNMENT': {
      const { id, ratee, raterGroupType, status } = entry.assignment;
      const self = raterGroupType === 'SELF';
      return {
        sentence: nextAssignment(ratee.displayName, self, due),
        words: entryAction(status === 'IN_PROGRESS', self),
        address: formAddress(id),
      };
    }
    case 'REVIEW_SESSION': {
      const { id, members, state } = entry.reviewSession;
      return {
        sentence: nextReviewSession(members.length, due),
        words: sessionAction(state),
        address: reviewSessionAddress(id),
      };
    }
  }
}

/**
 * The confirmation of a submitted assignment. Everything it
 * shows is the server's record of the assignment the address names, read by the route,
 * so a reload shows the same; what is still to do comes from the route.
 * For an assignment that is not submitted it replaces the address with the form's,
 * and it never says that something was submitted that was not.
 */
@Component({
  selector: 'app-confirmation-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    AvatarComponent,
    CardComponent,
    GroupChipComponent,
    IconComponent,
    IllustrationComponent,
    NextStepsComponent,
    NoFormComponent,
    RouterLink,
    SkeletonComponent,
    SubmittedHeroComponent,
  ],
  styleUrl: './confirmation.page.scss',
  templateUrl: './confirmation.page.html',
})
export class ConfirmationPage {
  /** The assignment the address names. */
  readonly assignmentId = input.required<string>();

  private readonly api = inject(AssignmentsApi);
  private readonly router = inject(Router);
  private readonly held = signal<State>({ kind: 'LOADING' });
  /** Everything asked of the person; null until it is read, and where it cannot be. */
  private readonly asked = signal<LandingPage | null>(null);
  private reading: readonly Subscription[] = [];

  protected readonly state = this.held.asReadonly();
  protected readonly words = CONFIRMATION;
  protected readonly form = FORM;
  protected readonly tryAgain = TRY_AGAIN;
  protected readonly back = BACK_TO_MY_SURVEYS;
  protected readonly mySurveys = MY_SURVEYS_ADDRESS;
  protected readonly readIt = READ_WHAT_YOU_SENT;
  /** The read-only view of the submitted form. */
  protected readonly formAddress = computed(() => {
    const assignment = this.assignment();
    return assignment ? formAddress(assignment.id) : [];
  });

  private readonly assignment = computed(() => {
    const state = this.held();
    return state.kind === 'SUBMITTED' ? state.assignment : null;
  });
  private readonly self = computed(
    () => this.assignment()?.raterGroupType === 'SELF',
  );

  protected readonly heading = computed(() => {
    const assignment = this.assignment();
    return assignment
      ? submittedSentence(assignment.ratee.displayName, this.self())
      : '';
  });
  protected readonly lede = computed(() => {
    const at = this.assignment()?.submittedAt;
    return at
      ? submittedAndFinal(formatDateTime(at))
      : '';
  });
  /** What was submitted: whose, in which cycle, on which survey, how much, and how it will be shown. */
  protected readonly what = computed(() => {
    const assignment = this.assignment();
    if (!assignment) {
      return null;
    }
    const {
      cycle,
      surveyTitle,
      progress,
      raterGroupType,
      anonymity,
      ratee,
      submittedAt,
    } = assignment;
    return {
      title: entryTitle(ratee.displayName, this.self()),
      name: ratee.displayName,
      self: this.self(),
      survey: surveyTitle,
      group: groupOf(raterGroupType),
      chip: relationshipChip(raterGroupType),
      sentAt: submittedAt,
      dueDate: cycle.dueDate,
      minimum: anonymity.minimum,
      where: cycle.name,
      progress:
        progress.required > 0
          ? requiredAnswers(outOf(progress.answered, progress.required))
          : FORM.noAnswerRequired,
    };
  });
  /**
   * The Still to do card: each thing still asked, as the hero says the first of it, with
   * the person it is for (or the self tile, or the review session's tile) and the way to it.
   */
  protected readonly stillList = computed(() => {
    const page = this.asked();
    return page
      ? stillToDo(page).map((entry) => ({
          key:
            entry.kind === 'ASSIGNMENT'
              ? entry.assignment.id
              : entry.reviewSession.id,
          person:
            entry.kind === 'ASSIGNMENT' &&
            entry.assignment.raterGroupType !== 'SELF'
              ? entry.assignment.ratee.displayName
              : null,
          icon:
            entry.kind === 'ASSIGNMENT' ? ('group-self' as const) : ('sections' as const),
          tone: entry.kind === 'ASSIGNMENT' ? 't-lavender' : 't-iris',
          started:
            entry.kind === 'ASSIGNMENT'
              ? entry.assignment.status === 'IN_PROGRESS'
              : entry.reviewSession.state !== 'NOT_STARTED',
          ...nextOf(entry),
        }))
      : [];
  });
  /** What is still to do: how many things, and the first of them. Null where the list could not be read. */
  protected readonly left = computed<StillToDo | null>(() => {
    const page = this.asked();
    if (!page) {
      return null;
    }
    const toDo = stillToDo(page);
    return toDo.length === 0
      ? { heading: CONFIRMATION.everything, next: null }
      : { heading: thingsLeft(toDo.length), next: nextOf(toDo[0]) };
  });

  private readonly requestId = computed(() => {
    const state = this.held();
    return state.kind === 'NONE' && state.failure instanceof ApiFailure
      ? state.failure.requestId
      : null;
  });
  protected readonly failedNext = computed(() =>
    tryAgainOrQuote(this.requestId()),
  );
  protected readonly cannotBeShownNext = computed(() =>
    [FORM.cannotBeShownNext, quote(this.requestId())].filter(Boolean).join(' '),
  );

  constructor() {
    effect(() => {
      this.assignmentId();
      untracked(() => this.load());
    });
    inject(DestroyRef).onDestroy(() => this.stopReading());
  }

  /** Reads the assignment and what is still to do. Also "Try again". */
  protected load(): void {
    this.stopReading();
    this.asked.set(null);
    const assignmentId = this.assignmentId();
    if (!isId<AssignmentId>(assignmentId)) {
      this.held.set({ kind: 'NONE', mode: 'NOT_FOUND', failure: null });
      return;
    }
    this.held.set({ kind: 'LOADING' });
    this.reading = [
      this.api.open(assignmentId).subscribe({
        next: (assignment) => {
          if (assignment.status === 'SUBMITTED') {
            this.held.set({ kind: 'SUBMITTED', assignment });
          } else {
            // Not submitted: the form is shown, and nothing here says otherwise.
            void this.router.navigate(formAddress(assignment.id), {
              replaceUrl: true,
            });
          }
        },
        error: (failure: unknown) =>
          this.held.set({
            kind: 'NONE',
            mode: modeAfter(failure, 'OPENING'),
            failure,
          }),
      }),
      this.api.landing().subscribe({
        next: (page) => this.asked.set(page),
        // The confirmation is not withheld for it: the aside then offers only the way back.
        error: () => this.asked.set(null),
      }),
    ];
  }

  private stopReading(): void {
    this.reading.forEach((subscription) => subscription.unsubscribe());
    this.reading = [];
  }
}
