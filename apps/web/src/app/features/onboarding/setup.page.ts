import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { BusyDirective, IconComponent, SkeletonComponent } from '../../shared/ui';
import {
  type SetupPlace,
  type SetupStepKey,
  isPlace,
  placeAfter,
  placeBefore,
} from './setup-progress';
import { SetupLogoComponent } from './setup-logo.component';
import { SetupRingComponent } from './setup-ring.component';
import { SetupStore } from './setup.store';
import {
  SETUP,
  SETUP_ACTS,
  SETUP_ICONS,
  SETUP_NAMES,
  SETUP_TITLES,
} from './setup.words';
import { CycleStepComponent } from './steps/cycle-step.component';
import { PeopleStepComponent } from './steps/people-step.component';
import { ProtectionStepComponent } from './steps/protection-step.component';
import { SurveyStepComponent } from './steps/survey-step.component';
import type { WizardStep } from './steps/wizard-step';

/** Where the wizard stands is in the address, so the browser's Back is the step before. */
export const STEP_PARAM = 'step';

/**
 * The set-up of a new organisation, full screen: where a super administrator
 * arrives after registering, and where an administrator returns to from the
 * checklist on Home. A first screen that shows the road, then one step at a
 * time, each of which can be passed over; what is done is read from the
 * organisation itself, so the wizard can be left at any moment and opens
 * again where there is something to do.
 */
@Component({
  selector: 'app-setup-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [SetupStore],
  imports: [
    RouterLink,
    BusyDirective,
    IconComponent,
    SkeletonComponent,
    SetupLogoComponent,
    SetupRingComponent,
    ProtectionStepComponent,
    PeopleStepComponent,
    SurveyStepComponent,
    CycleStepComponent,
  ],
  templateUrl: './setup.page.html',
  styleUrl: './setup.page.scss',
})
export class SetupPage {
  protected readonly store = inject(SetupStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly words = SETUP;
  protected readonly names = SETUP_NAMES;
  protected readonly icons = SETUP_ICONS;

  /** The place the address names; null where it names none. */
  private readonly asked = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => {
        const step = params.get(STEP_PARAM);
        return isPlace(step) ? step : null;
      }),
    ),
    { initialValue: null },
  );
  protected readonly steps = computed(() => this.store.progress().steps);
  private readonly keys = computed(() => this.steps().map((step) => step.key));
  /** Where the wizard stands; null until the organisation has been read. */
  protected readonly place = computed((): SetupPlace | null => {
    if (!this.store.known()) {
      return null;
    }
    const asked = this.asked();
    // A step that is not this person's to walk is no place to stand.
    return asked === null ||
      (asked !== 'welcome' && asked !== 'finish' && !this.keys().includes(asked))
      ? null
      : asked;
  });
  protected readonly moving = signal(false);

  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly shown = viewChild<WizardStep>('step');

  protected readonly organisation = this.store.organisation;
  protected readonly superAdmin = computed(
    () => this.store.role() === 'SUPER_ADMIN',
  );
  protected readonly states = computed(() =>
    this.steps().map((step) => step.state),
  );
  /** True on the first and the last screen: one centred column, no side. */
  protected readonly scene = computed(
    () => this.place() === 'welcome' || this.place() === 'finish',
  );
  protected readonly index = computed(() => {
    const place = this.place();
    return place === null || place === 'finish' || place === 'welcome'
      ? -1
      : this.keys().indexOf(place);
  });
  /** What is still open, first to last. */
  protected readonly open = computed(() => this.store.progress().open);
  protected readonly title = computed(() => {
    const place = this.place();
    if (place === 'finish' && !this.store.progress().complete) {
      return SETUP.sofar(this.store.progress().doneCount, this.steps().length);
    }
    return place ? SETUP_TITLES[place] : '';
  });
  protected readonly count = computed(() =>
    this.index() < 0 ? '' : SETUP.step(this.index() + 1, this.steps().length),
  );
  protected readonly before = computed(() => {
    const place = this.place();
    return place && place !== 'finish' ? placeBefore(place, this.keys()) : null;
  });
  /** The step shown is done as the organisation's own data has it. */
  protected readonly done = computed(
    () => this.steps()[this.index()]?.state === 'done',
  );
  protected readonly ready = computed(() => this.shown()?.ready() ?? false);
  protected readonly busy = computed(
    () => this.moving() || (this.shown()?.busy() ?? false),
  );
  /** The last screen's way on: the cycle that was made, or the first step still open. */
  protected readonly cycle = this.store.cycle;
  protected readonly nextAct = computed(() => {
    const open = this.open();
    return open ? SETUP_ACTS[open] : '';
  });

  constructor() {
    void this.store.load();
    // An address that names no place is given the place the set-up resumes at,
    // in the same history entry: Back never meets an empty wizard.
    effect(() => {
      if (this.store.known() && this.place() === null) {
        untracked(() => this.show(this.store.resume(), true));
      }
    });
    // The new place is announced by its title, and the keyboard starts from it.
    let last: SetupPlace | null = null;
    effect(() => {
      const place = this.place();
      const heading = this.heading();
      if (place && heading && place !== last) {
        if (last !== null) {
          heading.nativeElement.focus({ preventScroll: false });
        }
        last = place;
        untracked(() => this.store.stand(place));
      }
    });
  }

  protected stateWord(state: string): string {
    return state === 'done'
      ? SETUP.done
      : state === 'skipped'
        ? SETUP.skipped
        : SETUP.toDo;
  }

  /** Continue: the step saves what it holds, and the wizard moves on if it could. */
  protected async carryOn(): Promise<void> {
    const step = this.shown();
    if (!step || this.busy()) {
      return;
    }
    this.moving.set(true);
    try {
      if (await step.carryOn()) {
        this.forward();
      }
    } finally {
      this.moving.set(false);
    }
  }

  /** Skip: the step is left as it is and remembered as passed over. */
  protected skip(): void {
    const place = this.place();
    if (place && place !== 'finish' && place !== 'welcome') {
      this.store.skip(place);
      this.forward();
    }
  }

  protected forward(): void {
    const place = this.place();
    if (place) {
      this.goTo(placeAfter(place, this.keys()));
    }
  }

  protected back(): void {
    const before = this.before();
    if (before) {
      this.goTo(before);
    }
  }

  protected goTo(place: SetupPlace): void {
    this.show(place, false);
  }

  protected toStep(key: SetupStepKey): void {
    this.goTo(key);
  }

  private show(place: SetupPlace, replace: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [STEP_PARAM]: place },
      replaceUrl: replace,
    });
  }
}
