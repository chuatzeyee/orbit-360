import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { OnboardingService } from '../../../core/onboarding/onboarding.service';
import { SetupRingComponent } from '../../onboarding/setup-ring.component';
import { IconComponent, type IconName } from '../../../shared/ui';
import { AssignmentsApi } from '../data/assignments.api';
import { landingFigures } from '../landing/landing-figures';

/** What a member is asked to do, in order: a picture and two or three words each. */
const ASKED: readonly { icon: IconName; words: string }[] = [
  { icon: 'rating', words: 'Rate your colleagues' },
  { icon: 'comment', words: 'Add a comment' },
  { icon: 'report', words: 'Read your report' },
];

export const waiting = (count: number): string =>
  count === 1 ? '1 review waiting' : `${count} reviews waiting`;

/**
 * A member's first screen on this device, shown once: what they will be
 * asked to do, as three pictures, and how many reviews wait for them now.
 * Opening it is what marks it seen, so leaving any way does not bring it back.
 */
@Component({
  selector: 'app-welcome-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, SetupRingComponent],
  template: `
    <div class="page">
      <app-setup-ring class="ring rise" [states]="ring" [current]="-1" [size]="120" />
      <h1 class="headline rise">Welcome</h1>
      @if (name(); as name) {
        <p class="who rise">{{ name }}</p>
      }
      <ol class="asked">
        @for (one of asked; track one.words; let i = $index) {
          <li class="rise" [class]="'h' + i">
            <span class="pic" aria-hidden="true"><app-icon [name]="one.icon" [size]="20" /></span>
            {{ one.words }}
          </li>
        }
      </ol>
      @if (toDo(); as toDo) {
        <p class="pill t-royal wait rise" data-testid="welcome-waiting">
          <app-icon name="inbox" [size]="14" />{{ waitingWords(toDo) }}
        </p>
      }
      <a class="btn go lg rise" routerLink="/survey" data-testid="welcome-start"
        >{{ toDo() ? 'Start' : 'Continue' }}<app-icon name="next" [size]="18"
      /></a>
    </div>
  `,
  styleUrl: './welcome.page.scss',
})
export class WelcomePage {
  private readonly session = inject(SessionService);

  protected readonly asked = ASKED;
  protected readonly ring = ['done', 'done', 'done'] as const;
  protected readonly waitingWords = waiting;
  protected readonly name = computed(
    () => this.session.person()?.displayName ?? null,
  );
  /** Reviews still to do; nought where there are none or they could not be read. */
  protected readonly toDo = toSignal(
    inject(AssignmentsApi)
      .landing()
      .pipe(
        map((page) => landingFigures(page).toDo),
        catchError(() => of(0)),
      ),
    { initialValue: 0 },
  );

  constructor() {
    inject(OnboardingService).keep({ welcomed: true });
  }
}
