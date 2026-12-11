import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import type { LandingEntry, LandingPage as Answer } from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';
import {
  IconComponent,
  IllustrationComponent,
  SkeletonComponent,
} from '../../../shared/ui';
import { formAddress } from '../addresses';
import { mayPass } from '../form/form-mode';
import { reviewSessionAddress } from '../review-session/review-session.api';
import { sessionAction } from '../review-session/words';
import { AlertComponent } from '../stand-ins/alert.component';
import {
  MY_SURVEYS,
  TRY_AGAIN,
  entryAction,
  quote,
  tryAgainOrQuote,
} from '../words';
import { InstrumentLandingComponent } from './instrument-landing.component';
import { landingFigures } from './landing-figures';
import { factsOf } from './landing-sentence';
import { LandingStore } from './landing.store';

/** The one action: the first thing still to do, named for what it does. */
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
 * My feedback: everything asked of the signed-in person, drawn by one composition
 * from the server's answer: the sentence that states their situation, the figures and
 * the one action that follow from it, and the entries in the server's order. It shows
 * exactly one of loading, the list, nothing assigned and failed, and a failed load is
 * never shown as nothing assigned.
 */
@Component({
  selector: 'app-landing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    IconComponent,
    IllustrationComponent,
    InstrumentLandingComponent,
    SkeletonComponent,
  ],
  providers: [LandingStore],
  styleUrl: './landing.page.scss',
  templateUrl: './landing.page.html',
})
export class LandingPage {
  protected readonly store = inject(LandingStore);
  protected readonly words = MY_SURVEYS;
  protected readonly tryAgain = TRY_AGAIN;

  private readonly page = computed<Answer | null>(() => {
    const state = this.store.state();
    return state.kind === 'LIST' || state.kind === 'NOTHING'
      ? state.page
      : null;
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
  /** The one go button: the first thing still to do. */
  protected readonly next = computed(() => {
    const first = this.figures()?.first;
    return first ? actionOf(first) : null;
  });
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
