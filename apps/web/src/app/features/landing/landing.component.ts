import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  type TemplateRef,
  ViewEncapsulation,
  afterNextRender,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { PageBleed } from '../../core/layout/page-bleed';
import { NEUE_ENGINE } from '../reports/neue-view/engine/engine.token';
import { LandingBarComponent } from './bar/landing-bar.component';
import { type Door, DoorSection } from './door/door.section';
import { LandingReelComponent } from './example/landing-reel.component';
import { LANDING_WORDS } from './landing.words';
import { LandingMotion } from './motion/landing-motion';
import { LANDING_STAGE, type LandingStage } from './motion/landing-stage';
import { STRIP_CHAPTERS } from './ring/hero-ring.data';
import { AnonymitySection } from './sections/anonymity.section';
import { BuilderSection } from './sections/builder.section';
import { ClosingSection } from './sections/closing.section';
import { GroupsSection } from './sections/groups.section';
import { HeroSection } from './sections/hero.section';
import { OrganisationSection } from './sections/organisation.section';
import { ReportSection } from './sections/report.section';
import { WhySection } from './sections/why.section';

/**
 * Orbit's front door at its own address: what the product does and why to
 * choose it, said as a reel that is scrolled. Each section is one page of it
 * on one of the reel's flat fields, entered by the reel's own engine; the
 * ring of the example report unrolls into a strip under the top of the
 * window as the page is read and comes back down at its end; and the example
 * report itself can be played on the real stage. The ways in are the sign-in
 * page's own, handed here as a template and drawn in the hero and again at
 * the close. Nothing on the page is an invented figure, name or quotation.
 */
@Component({
  selector: 'app-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    HeroSection,
    GroupsSection,
    AnonymitySection,
    ReportSection,
    BuilderSection,
    OrganisationSection,
    WhySection,
    ClosingSection,
    LandingReelComponent,
    LandingBarComponent,
    DoorSection,
  ],
  providers: [
    { provide: LANDING_STAGE, useExisting: forwardRef(() => LandingComponent) },
  ],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss',
})
export class LandingComponent implements LandingStage {
  /** The ways in, as the sign-in page draws them. */
  readonly ways = input.required<TemplateRef<unknown>>();
  /**
   * True where the ways in are a form of some length (the test-only build's
   * list of people): it is then set on a sheet of its own, once, and not
   * drawn a second time at the close.
   */
  readonly sheet = input(false);
  /**
   * Set where the page is the short front door (an organisation's address,
   * or a second sign-in Orbit itself sent the tab on to): one page, with
   * these words round the ways in, and none of the account of the product.
   */
  readonly door = input<Door | null>(null);
  /** The address the person was going to, for the ways in of the bar. */
  readonly returnTo = input<string | null>(null);

  protected readonly words = LANDING_WORDS;
  protected readonly chapters = STRIP_CHAPTERS;
  /** The button the example report was asked from: the stage grows out of it and folds back into it. */
  protected readonly anchor = signal<HTMLElement | null>(null);
  /** True from the first time the example report is asked for: its chunk is then fetched if it was not yet. */
  protected readonly asked = signal(false);
  /** Set once the reader is near the example or reaches for a button that plays it: its chunk is fetched then, not at arrival. */
  private near = false;
  private readonly hero = viewChild(HeroSection);
  private readonly report = viewChild(ReportSection);

  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');
  private readonly strip = viewChild.required<ElementRef<HTMLElement>>('strip');
  private readonly makeEngine = inject(NEUE_ENGINE);
  private readonly bleed = inject(PageBleed);
  private motion: LandingMotion | null = null;
  /** What waits for the page's motion to start. */
  private waiting: (() => void)[] = [];

  constructor() {
    this.bleed.on.set(true);
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => this.bleed.on.set(false));
    afterNextRender(() => {
      const root = this.root().nativeElement;
      const strip = this.strip().nativeElement;
      const engine = this.makeEngine(root, () => strip);
      this.motion = new LandingMotion({
        root,
        strip,
        engine,
        bar: root.querySelector<HTMLElement>('.lp-bar'),
      });
      const stopNear = this.watchNear(root);
      const waiting = this.waiting;
      this.waiting = [];
      if (this.motion.moves()) {
        waiting.forEach((run) => run());
      }
      destroyRef.onDestroy(() => {
        stopNear();
        this.motion?.destroy();
        this.motion = null;
        engine.destroy();
      });
    });
  }

  moves(): boolean {
    return this.motion?.moves() ?? false;
  }

  whenMoving(run: () => void): void {
    if (!this.motion) {
      this.waiting.push(run);
    } else if (this.motion.moves()) {
      run();
    }
  }

  replay(part: HTMLElement): void {
    this.motion?.replay(part);
  }

  turn(part: HTMLElement, kind: 'rise' | 'wipe' | 'split' | 'cut'): void {
    this.motion?.turn(part, kind);
  }

  /** Opens the example report out of the button pressed. */
  protected play(button: HTMLElement): void {
    this.anchor.set(button);
    this.asked.set(true);
    this.hold(true);
  }

  protected closed(): void {
    this.anchor.set(null);
    this.hold(false);
  }

  /** Back to the top of the page, where the ways in are, with the keyboard at its title. */
  protected toTop(): void {
    const root = this.root().nativeElement;
    const still =
      !this.moves() ||
      typeof matchMedia !== 'function' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.ownerDocument.defaultView?.scrollTo({
      top: 0,
      behavior: still ? 'auto' : 'smooth',
    });
    root
      .querySelector<HTMLElement>('#lp-hero-title')
      ?.focus({ preventScroll: true });
  }

  /** Fetches the part that holds the real stage and the report engine, ahead of the press that will ask for it. */
  private fetchReel(): void {
    if (!this.near) {
      this.near = true;
      void import('./example/landing-reel.component').catch(() => undefined);
    }
  }

  /** The miniatures stand still while the example has the whole window. */
  private hold(held: boolean): void {
    this.hero()?.mini().hold(held);
    this.report()?.mini().hold(held);
  }

  /** Says the reader is near the example once its section is a window away, or a button that plays it is pointed at or reached by keyboard. */
  private watchNear(root: HTMLElement): () => void {
    const reach = (event: Event): void => {
      if ((event.target as Element | null)?.closest?.('[data-act="play-example"]')) {
        this.fetchReel();
      }
    };
    root.addEventListener('pointerover', reach, { passive: true });
    root.addEventListener('focusin', reach);
    const section = root.querySelector('.lp-report');
    const observer =
      section && typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                this.fetchReel();
                observer?.disconnect();
              }
            },
            { rootMargin: '100% 0px' },
          )
        : null;
    if (section) {
      observer?.observe(section);
    }
    return () => {
      root.removeEventListener('pointerover', reach);
      root.removeEventListener('focusin', reach);
      observer?.disconnect();
    };
  }
}
