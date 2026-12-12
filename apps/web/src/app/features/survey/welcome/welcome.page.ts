import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { OnboardingService } from '../../../core/onboarding/onboarding.service';
import { SetupMotion } from '../../onboarding/motion/setup-motion';
import { SetupRingComponent } from '../../onboarding/setup-ring.component';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { NEUE_ENGINE } from '../../reports/neue-view/engine/engine.token';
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
 * It arrives as the set-up's first screen does: the ring opens among its
 * orbits, the title rises a word at a time, and the three lines follow.
 */
@Component({
  selector: 'app-welcome-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, SetupRingComponent, NeueWordsComponent],
  template: `
    <div #page class="page">
      <div class="crest">
        <div class="orbits" aria-hidden="true" data-in="orbit">
          <i class="wz-orb o1"></i><i class="wz-orb o2"></i><i class="wz-orb o3"></i>
          <i class="wz-planet p1"></i><i class="wz-planet p2"></i><i class="wz-planet p3"></i>
        </div>
        <app-setup-ring class="ring" data-in="ring" [states]="ring" [current]="-1" [size]="120" />
      </div>
      <h1 class="headline" data-in="words" data-o="3"><app-neue-words text="Welcome" /></h1>
      @if (name(); as name) {
        <p class="who" data-in="rise" data-o="5">{{ name }}</p>
      }
      <ol class="asked" data-in="rise" data-o="6">
        @for (one of asked; track one.words; let i = $index) {
          <li [class]="'h' + i" data-in="rise" [attr.data-o]="7 + i">
            <span class="pic" aria-hidden="true"><app-icon [name]="one.icon" [size]="20" /></span>
            {{ one.words }}
          </li>
        }
      </ol>
      @if (toDo(); as toDo) {
        <p class="pill t-royal wait" data-testid="welcome-waiting">
          <app-icon name="inbox" [size]="14" />{{ waitingWords(toDo) }}
        </p>
      }
      <a class="btn go lg" routerLink="/survey" data-testid="welcome-start" data-in="fade" data-o="10"
        >{{ toDo() ? 'Start' : 'Continue' }}<app-icon name="next" [size]="18"
      /></a>
    </div>
  `,
  styleUrl: './welcome.page.scss',
})
export class WelcomePage {
  private readonly session = inject(SessionService);
  private readonly page = viewChild.required<ElementRef<HTMLElement>>('page');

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
    const makeEngine = inject(NEUE_ENGINE);
    let motion: SetupMotion | null = null;
    // The screen arrives once, by the reel's own entrances; where nothing moves it simply stands.
    afterNextRender(() => {
      const page = this.page().nativeElement;
      motion = new SetupMotion(page, makeEngine(page, () => null));
      motion.enter(page);
    });
    inject(DestroyRef).onDestroy(() => motion?.destroy());
  }
}
