import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BusyDirective, IconComponent, SkeletonComponent } from '../../shared/ui';
import { NeueWordsComponent } from '../reports/design-view/kit/neue-words.component';
import { NEUE_ENGINE } from '../reports/neue-view/engine/engine.token';
import { SetupMotion, type Turn } from './motion/setup-motion';
import { NO_STAGE, SETUP_STAGE, type SetupStage } from './motion/setup-stage';
import {
  type SetupPlace,
  type SetupStepKey,
  isPlace,
  placeAfter,
  placeBefore,
} from './setup-progress';
import { SetupDrafts } from './setup-drafts';
import { SetupLogoComponent } from './setup-logo.component';
import { SETUP_HUES, SetupRingComponent } from './setup-ring.component';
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
import { StructureStepComponent } from './steps/structure-step.component';
import { SurveyStepComponent } from './steps/survey-step.component';
import type { WizardStep } from './steps/wizard-step';

/** Where the wizard stands is in the address, so the browser's Back is the step before. */
export const STEP_PARAM = 'step';

/** What the steps ask of the wizard's motion, from before it has started to after it has gone. */
class StageDoor implements SetupStage {
  motion: SetupMotion | null = null;
  moves = (): boolean => this.motion?.moves() ?? false;
  replay: SetupStage['replay'] = (part) => (this.motion ?? NO_STAGE).replay(part);
  play: SetupStage['play'] = (el, kind, at) =>
    (this.motion ?? NO_STAGE).play(el, kind, at);
  hold: SetupStage['hold'] = (list, rows, lifted) =>
    (this.motion ?? NO_STAGE).hold(list, rows, lifted);
  from: SetupStage['from'] = (el, box) => (this.motion ?? NO_STAGE).from(el, box);
  slide: SetupStage['slide'] = (el, x, y) =>
    (this.motion ?? NO_STAGE).slide(el, x, y);
}

/**
 * The set-up of a new organisation, full screen: where a super administrator
 * arrives after registering, and where an administrator returns to from the
 * checklist on Home. A first screen that shows the road, then one step at a
 * time, each of which can be passed over; what is done is read from the
 * organisation itself, so the wizard can be left at any moment and opens
 * again where there is something to do.
 *
 * It moves as the report does: one place gives way to the next by a page
 * turn of the reel's engine, each place arrives by the engine's entrances,
 * and one ring is carried through all of them.
 */
@Component({
  selector: 'app-setup-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    SetupStore,
    SetupDrafts,
    StageDoor,
    { provide: SETUP_STAGE, useExisting: StageDoor },
  ],
  imports: [
    RouterLink,
    BusyDirective,
    IconComponent,
    SkeletonComponent,
    NeueWordsComponent,
    SetupLogoComponent,
    SetupRingComponent,
    ProtectionStepComponent,
    StructureStepComponent,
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
  private readonly door = inject(StageDoor);
  private readonly makeEngine = inject(NEUE_ENGINE);

  protected readonly words = SETUP;
  protected readonly names = SETUP_NAMES;
  protected readonly icons = SETUP_ICONS;
  protected readonly hues = SETUP_HUES;

  /** The place the address names; null where it names none. */
  private readonly asked = signal<SetupPlace | null>(null);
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

  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly shown = viewChild<WizardStep>('step');
  private readonly sceneEl = viewChild.required<ElementRef<HTMLElement>>('stageScene');
  private readonly ringEl = viewChild.required('ring', {
    read: ElementRef<HTMLElement>,
  });
  private readonly barEl = viewChild<ElementRef<HTMLElement>>('bar');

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

  /** The place last drawn; null before the first. */
  private last: SetupPlace | null = null;
  /** What was drawn of the place being left, kept under or over the next one while the page turns. */
  private ghost: HTMLElement | null = null;
  /** Where the ring stood in the place being left. */
  private ringWas: DOMRect | null = null;

  constructor() {
    void this.store.load();
    // The address is read here rather than as a signal of the route's own: the place
    // being left is pictured in the moment before the next one is asked for.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const step = params.get(STEP_PARAM);
      const asked = isPlace(step) ? step : null;
      if (asked !== this.asked()) {
        this.picture();
        this.asked.set(asked);
      }
    });
    // An address that names no place is given the place the set-up resumes at,
    // in the same history entry: Back never meets an empty wizard.
    effect(() => {
      if (this.store.known() && this.place() === null) {
        untracked(() => this.show(this.store.resume(), true));
      }
    });
    // Once a place is drawn: it is turned to, announced by its title, and the keyboard starts from it.
    afterRenderEffect(() => {
      const place = this.place();
      const heading = this.heading();
      if (place && heading && place !== this.last) {
        untracked(() => this.arrive(place, heading.nativeElement));
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.ghost?.remove();
      this.door.motion?.destroy();
      this.door.motion = null;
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

  /** Skip: the step is left as it is and remembered as passed over. What was typed in it is not dropped. */
  protected async skip(): Promise<void> {
    const place = this.place();
    if (!place || place === 'finish' || place === 'welcome' || this.busy()) {
      return;
    }
    const step = this.shown();
    if (step?.passOver) {
      this.moving.set(true);
      try {
        await step.passOver();
      } finally {
        this.moving.set(false);
      }
    }
    this.store.skip(place);
    this.forward();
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

  /** The keyboard has reached something an entrance still holds out of sight: the place stands whole at once. */
  protected reached(event: FocusEvent): void {
    const scene = this.sceneEl().nativeElement;
    if (event.target !== this.heading()?.nativeElement) {
      this.door.motion?.settle(scene);
    }
  }

  private show(place: SetupPlace, replace: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [STEP_PARAM]: place },
      replaceUrl: replace,
    });
  }

  /** Where a place stands along the road: the first screen before every step, the last after. */
  private along(place: SetupPlace): number {
    return place === 'welcome'
      ? -1
      : place === 'finish'
        ? this.keys().length
        : this.keys().indexOf(place);
  }

  private motion(): SetupMotion {
    if (!this.door.motion) {
      const root = this.root().nativeElement;
      this.door.motion = new SetupMotion(
        root,
        this.makeEngine(root, () => null),
      );
    }
    return this.door.motion;
  }

  /** Keeps what is drawn of the place in hand, for the page turn that leaves it. Nothing where nothing moves. */
  private picture(): void {
    const motion = this.door.motion;
    if (this.last === null || !motion?.moves()) {
      return;
    }
    motion.finish();
    this.ghost?.remove();
    const scene = this.sceneEl().nativeElement;
    const ghost = scene.cloneNode(true) as HTMLElement;
    ghost.classList.add('ghost');
    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    // A picture: it answers to no label, names no title and joins no group of choices.
    for (const el of Array.from(ghost.querySelectorAll('[id], [name], [for]'))) {
      el.removeAttribute('id');
      el.removeAttribute('name');
      el.removeAttribute('for');
    }
    // And it says nothing: what was announced is not announced again.
    for (const el of Array.from(ghost.querySelectorAll('[aria-live], [role="status"]'))) {
      el.remove();
    }
    // A step's sheet leaves the document with the step: the picture keeps a copy of each sheet that draws it.
    const marks = new Set<string>();
    for (const el of Array.from(ghost.querySelectorAll('*'))) {
      for (const { name } of Array.from(el.attributes)) {
        if (name.startsWith('_ngcontent-') || name.startsWith('_nghost-')) {
          marks.add(name);
        }
      }
    }
    const sheets = Array.from(
      scene.ownerDocument.head.querySelectorAll('style'),
    ).filter((sheet) =>
      [...marks].some((mark) => sheet.textContent?.includes(mark)),
    );
    ghost.append(...sheets.map((sheet) => sheet.cloneNode(true)));
    scene.before(ghost);
    ghost.scrollTop = scene.scrollTop;
    this.ghost = ghost;
    this.ringWas = this.ringEl().nativeElement.getBoundingClientRect();
  }

  private arrive(place: SetupPlace, heading: HTMLElement): void {
    const first = this.last === null;
    const from = this.last;
    const dir = first || this.along(place) >= this.along(from ?? place) ? 1 : -1;
    this.last = place;
    const motion = this.motion();
    const scene = this.sceneEl().nativeElement;
    const ring = this.ringEl().nativeElement;
    const ghost = this.ghost;
    this.ghost = null;
    scene.scrollTop = 0;
    if (ghost && motion.moves()) {
      // The last screen rises over the set-up; every other place is wiped to, as a page of the report is.
      const turn: Turn = place === 'finish' || from === 'finish' ? 'rise' : 'wipe';
      ghost.classList.toggle('over', dir < 0);
      void motion.turn(ghost, scene, dir, turn).then(() => ghost.remove());
    } else {
      ghost?.remove();
      motion.enter(scene);
    }
    if (first) {
      motion.play(ring, 'ring');
    } else {
      motion.from(ring, this.ringWas);
      // The keyboard starts from the title, which is what a screen reader says of the new place.
      heading.focus({ preventScroll: true });
    }
    this.ringWas = null;
    motion.replay(ring);
    motion.replay(this.barEl()?.nativeElement);
    this.store.stand(place);
  }
}
