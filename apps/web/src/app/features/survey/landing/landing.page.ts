import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LandingEntry, LandingPage as Answer } from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';
import { ShellNav } from '../../../core/layout/shell-nav';
import { LookService } from '../../../core/theme/look.service';
import {
  CardComponent,
  EmptyStateComponent,
  HeroBandComponent,
  IconComponent,
  IllustrationComponent,
  OrbitComponent,
  ProgressRingComponent,
  SkeletonComponent,
  formatDateOnly,
} from '../../../shared/ui';
import { formAddress } from '../addresses';
import { mayPass } from '../form/form-mode';
import { reviewSessionAddress } from '../review-session/review-session.api';
import { sessionAction } from '../review-session/words';
import { AlertComponent } from '../stand-ins/alert.component';
import {
  MY_FEEDBACK,
  MY_SURVEYS,
  TIPS,
  TRY_AGAIN,
  daysLeft,
  entryAction,
  forms,
  greeting,
  quote,
  productHour,
  tryAgainOrQuote,
} from '../words';
import { AssignmentRowComponent } from './assignment-row.component';
import { InstrumentLandingComponent } from './instrument-landing.component';
import { landingFigures } from './landing-figures';
import { factsOf, landingSentence } from './landing-sentence';
import { LandingStore } from './landing.store';
import { ReviewSessionEntryComponent } from './review-session-entry.component';

/** What tells one entry from another in the list. A third kind of entry fails the type-check here. */
function keyOf(entry: LandingEntry): string {
  switch (entry.kind) {
    case 'ASSIGNMENT':
      return entry.assignment.id;
    case 'REVIEW_SESSION':
      return entry.reviewSession.id;
  }
}

/** The hero's one action: the first thing still to do, named for what it does. */
function actionOf(entry: LandingEntry): {
  readonly words: string;
  readonly address: string[];
  readonly started: boolean;
} {
  switch (entry.kind) {
    case 'ASSIGNMENT': {
      const { id, raterGroupType, status } = entry.assignment;
      const started = status === 'IN_PROGRESS';
      return {
        words: entryAction(started, raterGroupType === 'SELF'),
        address: formAddress(id),
        started,
      };
    }
    case 'REVIEW_SESSION': {
      const { id, state } = entry.reviewSession;
      return {
        words: sessionAction(state),
        address: reviewSessionAddress(id),
        started: state !== 'NOT_STARTED',
      };
    }
  }
}

/**
 * My feedback: everything asked
 * of the signed-in person. A hero greets them and opens with the sentence that states
 * their situation, with the figures and the one action that follow from
 * the same answer; the promise strip says once how each kind of feedback is shown; the entries follow in the server's order, what is still to do as task
 * cards and what was sent as rows. It shows exactly one of loading, the list, nothing
 * assigned and failed, and a failed load is never shown as nothing assigned. Under the Instrument look the same answer is drawn by the Instrument
 * composition instead; the Luminous one is untouched.
 */
@Component({
  selector: 'app-landing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    AssignmentRowComponent,
    CardComponent,
    EmptyStateComponent,
    HeroBandComponent,
    IconComponent,
    IllustrationComponent,
    InstrumentLandingComponent,
    OrbitComponent,
    ProgressRingComponent,
    ReviewSessionEntryComponent,
    RouterLink,
    SkeletonComponent,
  ],
  providers: [LandingStore],
  styleUrl: './landing.page.scss',
  templateUrl: './landing.page.html',
})
export class LandingPage {
  protected readonly store = inject(LandingStore);
  /** The shell's view of the signed-in person; absent outside the shell. */
  private readonly nav = inject(ShellNav, { optional: true });
  /** The look in force: the one place this page tells the two compositions apart. */
  protected readonly look = inject(LookService).look;

  protected readonly words = MY_SURVEYS;
  protected readonly mine = MY_FEEDBACK;
  protected readonly tips = TIPS;
  protected readonly tryAgain = TRY_AGAIN;
  protected readonly date = formatDateOnly;
  protected readonly keyOf = keyOf;
  protected readonly forms = forms;

  private readonly page = computed<Answer | null>(() => {
    const state = this.store.state();
    return state.kind === 'LIST' || state.kind === 'NOTHING'
      ? state.page
      : null;
  });

  /** "Good afternoon, Priya Norwood": the full name, never a guess at a first name. */
  protected readonly hello = computed(() => {
    const name = this.nav?.person()?.displayName;
    const words = greeting(productHour(new Date()));
    return name ? `${words}, ${name}` : words;
  });
  /** The opening sentence. */
  protected readonly sentence = computed(() => {
    const page = this.page();
    return page ? landingSentence(page) : '';
  });
  protected readonly figures = computed(() => {
    const page = this.page();
    return page ? landingFigures(page) : null;
  });
  /** The one cycle every entry belongs to; null where there are several, or none. */
  protected readonly cycle = computed(() => {
    const cycles = (this.page()?.items ?? []).map(
      (entry) => factsOf(entry).cycle,
    );
    return cycles.length > 0 && cycles.every(({ id }) => id === cycles[0].id)
      ? cycles[0]
      : null;
  });
  /**
   * The due pill: the days left to the earliest date of what is still to do, amber when
   * close, rose once the server says overdue. The date itself is in the hero's sentence.
   */
  protected readonly due = computed(() => {
    const first = this.figures()?.first;
    if (!first) {
      return null;
    }
    const facts = factsOf(first);
    const days = this.figures()?.dueIn ?? null;
    return {
      words: facts.isOverdue
        ? 'Overdue'
        : daysLeft(days) || `Due ${formatDateOnly(facts.cycle.dueDate)}`,
      tone: facts.isOverdue
        ? 't-rose'
        : days !== null && days <= 3
          ? 't-amber'
          : 't-slate',
    };
  });
  /** The hero's one go button: the first thing still to do. */
  protected readonly next = computed(() => {
    const first = this.figures()?.first;
    return first ? actionOf(first) : null;
  });
  protected readonly toDo = computed(() =>
    (this.page()?.items ?? []).filter((entry) => factsOf(entry).isToDo),
  );
  /**
   * The task cards that take the whole width: every review session, and the last of a
   * run of an odd number of single forms, so that no card stands beside a hole.
   */
  protected readonly wide = computed(() => {
    const wide = new Set<string>();
    let run: LandingEntry[] = [];
    const close = () => {
      if (run.length % 2 === 1) {
        wide.add(keyOf(run[run.length - 1]));
      }
      run = [];
    };
    for (const entry of this.toDo()) {
      if (entry.kind === 'REVIEW_SESSION') {
        close();
        wide.add(keyOf(entry));
      } else {
        run.push(entry);
      }
    }
    close();
    return wide;
  });
  protected readonly sent = computed(() =>
    (this.page()?.items ?? []).filter((entry) => !factsOf(entry).isToDo),
  );
  private readonly failure = computed(() => {
    const state = this.store.state();
    return state.kind === 'FAILED' ? state.failure : null;
  });
  /** Trying again is offered only where it can help: not for a survey version that cannot be read. */
  protected readonly canTryAgain = computed(() => mayPass(this.failure()));
  protected readonly failedNext = computed(() => {
    const failure = this.failure();
    const requestId = failure instanceof ApiFailure ? failure.requestId : null;
    return this.canTryAgain() ? tryAgainOrQuote(requestId) : quote(requestId);
  });

  constructor() {
    this.store.load();
  }
}
