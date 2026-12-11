import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { TourName } from '../../../core/onboarding/onboarding-memory';
import { OnboardingService } from '../../../core/onboarding/onboarding.service';
import { IconComponent, uniqueName } from '../../../shared/ui';
import {
  CLOSED,
  type Box,
  type TourMark,
  type TourState,
  back,
  begin,
  countOf,
  dockAt,
  isFirst,
  isLast,
  markOf,
  next,
  opensUnasked,
  placeBubble,
} from './tour-state';

/** How long a page is given to draw the controls a walkthrough points at, and how often it is looked at. */
const LOOKS = 16;
const LOOK_EVERY_MS = 250;
/** Under this width the label is docked, as the shell's own tab bar is shown. */
const PHONE_BELOW = 900;
/** The room the tab bar takes under a docked label, and the top bar over one. */
const FOOT_ROOM = 88;
const HEAD_ROOM = 68;
/** What a label keeps off where it can. */
const NEIGHBOURS =
  ':is(main, app-rail) :is(a[href], button, input, select, textarea, h1, h2, h3, label, p, li, dt, dd, td, th, [role="tab"])';

/**
 * A walkthrough of one page: a small help control, and while it is open a
 * label beside one real control at a time with Next, Back and Skip. It opens
 * by itself the first time a person meets the page on a device and from the
 * help control ever after.
 *
 * The label is a small dialog that is not modal: the page stays in reach,
 * the control pointed at is ringed and never covered, and can be used while
 * the label stands. Focus moves to the label's main button at each mark, so
 * a keyboard walks it with Enter; the arrow keys go on and back, Escape
 * closes, and focus then returns to the help control.
 */
@Component({
  selector: 'app-tour',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <button
      #help
      type="button"
      class="icon-btn bordered help"
      aria-label="Walkthrough"
      title="Walkthrough"
      aria-haspopup="dialog"
      [attr.aria-expanded]="mark() !== null"
      (click)="toggle()"
    >
      <app-icon name="help" [size]="18" />
    </button>
    @if (mark(); as mark) {
      <div
        class="ring"
        aria-hidden="true"
        [style.top.px]="ring().top"
        [style.left.px]="ring().left"
        [style.width.px]="ring().width"
        [style.height.px]="ring().height"
      ></div>
      <!-- Its keys are heard from the buttons inside it; the label itself takes no focus. -->
      <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -->
      <div
        #bubble
        class="bubble"
        role="dialog"
        aria-modal="false"
        data-testid="tour-mark"
        [class.over]="at().side === 'over'"
        [class.docked]="at().dock !== null"
        [class.head]="at().dock === 'head'"
        [attr.aria-labelledby]="labelId"
        [attr.aria-describedby]="countId"
        [style.top.px]="at().dock ? null : at().top"
        [style.left.px]="at().dock ? null : at().left"
        (keydown)="keys($event)"
      >
        <p class="label" [id]="labelId">{{ mark.label }}</p>
        <div class="row">
          <span class="count" [id]="countId">{{ count() }}</span>
          <span class="moves">
            @if (!last()) {
              <button type="button" class="btn ghost sm" (click)="close()">
                Skip
              </button>
            }
            @if (!first()) {
              <button type="button" class="btn quiet sm" (click)="goBack()">
                Back
              </button>
            }
            <button
              #main
              type="button"
              class="btn primary sm"
              (click)="goOn()"
            >
              {{ last() ? 'Done' : 'Next' }}
            </button>
          </span>
        </div>
      </div>
    }
  `,
  styleUrl: './tour.component.scss',
})
export class TourComponent {
  /** Which walkthrough this is: what the device remembers having shown. */
  readonly name = input.required<TourName>();
  readonly marks = input.required<readonly TourMark[]>();

  private readonly document = inject(DOCUMENT);
  private readonly onboarding = inject(OnboardingService);
  private readonly help = viewChild.required<ElementRef<HTMLElement>>('help');
  private readonly main = viewChild<ElementRef<HTMLElement>>('main');
  private readonly bubble = viewChild<ElementRef<HTMLElement>>('bubble');

  protected readonly labelId = uniqueName('tour-label');
  protected readonly countId = uniqueName('tour-count');

  private readonly state = signal<TourState>(CLOSED);
  protected readonly mark = computed(() => markOf(this.state()));
  protected readonly count = computed(() => countOf(this.state()));
  protected readonly first = computed(() => isFirst(this.state()));
  protected readonly last = computed(() => isLast(this.state()));
  protected readonly ring = signal({ top: 0, left: 0, width: 0, height: 0 });
  protected readonly at = signal<{
    top: number;
    left: number;
    side: string;
    dock: 'foot' | 'head' | null;
  }>({ top: 0, left: 0, side: 'under', dock: null });

  private looks = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private frame = 0;
  private readonly again = (): void => this.placeSoon();

  constructor() {
    afterNextRender(() => this.openUnasked());
    inject(DestroyRef).onDestroy(() => {
      this.stopLooking();
      this.unlisten();
    });
  }

  /** The first meeting: wait for the page's controls, then open once and remember it. */
  private openUnasked(): void {
    const memory = this.onboarding.memory();
    if (!opensUnasked(this.name(), memory.tours, this.onboarding.quiet())) {
      return;
    }
    const look = (): void => {
      this.timer = null;
      if (this.open()) {
        this.onboarding.keep({
          tours: [...this.onboarding.memory().tours, this.name()],
        });
        return;
      }
      this.looks += 1;
      if (this.looks < LOOKS) {
        this.timer = setTimeout(look, LOOK_EVERY_MS);
      }
    };
    this.timer = setTimeout(look, LOOK_EVERY_MS);
  }

  protected toggle(): void {
    if (this.mark()) {
      this.close();
    } else {
      this.stopLooking();
      this.open();
    }
  }

  /** Opens on the marks whose controls are on the page now. False where there is none. */
  private open(): boolean {
    const state = begin(this.marks(), (target) => this.find(target) !== null);
    this.set(state);
    return state.at !== null;
  }

  protected goOn(): void {
    this.set(next(this.state()));
  }

  protected goBack(): void {
    this.set(back(this.state()));
  }

  protected close(): void {
    this.set(CLOSED);
  }

  protected keys(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      this.close();
    } else if (event.key === 'ArrowRight') {
      this.goOn();
    } else if (event.key === 'ArrowLeft') {
      this.goBack();
    }
  }

  private set(state: TourState): void {
    const was = this.state().at !== null;
    this.state.set(state);
    if (state.at === null) {
      this.unlisten();
      if (was) {
        this.help().nativeElement.focus({ preventScroll: true });
      }
      return;
    }
    if (!was) {
      const view = this.document.defaultView;
      view?.addEventListener('resize', this.again);
      view?.addEventListener('scroll', this.again, true);
    }
    this.bring(this.find(state.marks[state.at].target));
    this.placeSoon(true);
  }

  private placeSoon(focus = false): void {
    const view = this.document.defaultView;
    if (!view) {
      return;
    }
    view.cancelAnimationFrame(this.frame);
    this.frame = view.requestAnimationFrame(() => {
      this.place();
      if (focus) {
        this.main()?.nativeElement.focus({ preventScroll: true });
      }
    });
  }

  /** Rings the control and stands the label clear of it. A control that has gone is passed over. */
  private place(): void {
    const mark = this.mark();
    const view = this.document.defaultView;
    if (!mark || !view) {
      return;
    }
    const target = this.find(mark.target);
    if (!target) {
      this.goOn();
      return;
    }
    const box = target.getBoundingClientRect();
    const pad = 4;
    this.ring.set({
      top: box.top - pad,
      left: box.left - pad,
      width: box.width + 2 * pad,
      height: box.height + 2 * pad,
    });
    const bubble = this.bubble()?.nativeElement.getBoundingClientRect();
    const ringed = {
      top: box.top - pad,
      left: box.left - pad,
      width: box.width + 2 * pad,
      height: box.height + 2 * pad,
    };
    const size = { width: bubble?.width ?? 260, height: bubble?.height ?? 110 };
    if (view.innerWidth < PHONE_BELOW) {
      const dock = dockAt(
        ringed,
        { height: view.innerHeight },
        size.height + FOOT_ROOM,
        size.height + HEAD_ROOM,
      );
      this.at.set({ top: 0, left: 0, side: 'under', dock });
      return;
    }
    this.at.set({
      ...placeBubble(
        ringed,
        size,
        { width: view.innerWidth, height: view.innerHeight },
        this.neighbours(target),
      ),
      dock: null,
    });
  }

  /** Brings the control into view: on a phone to the top of the page, clear of the docked label. */
  private bring(target: HTMLElement | null): void {
    const view = this.document.defaultView;
    if (!target || !view) {
      return;
    }
    if (view.innerWidth >= PHONE_BELOW) {
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
      return;
    }
    const top = target.getBoundingClientRect().top;
    view.scrollTo({ top: Math.max(0, view.scrollY + top - HEAD_ROOM - 16) });
  }

  /** The page's other controls and headings in the window now: what the label keeps off where it can. */
  private neighbours(target: HTMLElement): Box[] {
    const view = this.document.defaultView;
    const own = this.bubble()?.nativeElement;
    const found: Box[] = [];
    if (!view) {
      return found;
    }
    for (const each of Array.from(
      this.document.querySelectorAll<HTMLElement>(NEIGHBOURS),
    )) {
      if (
        each === target ||
        each.contains(target) ||
        target.contains(each) ||
        own?.contains(each)
      ) {
        continue;
      }
      const box = each.getBoundingClientRect();
      if (
        box.width > 0 &&
        box.height > 0 &&
        box.bottom > 0 &&
        box.top < view.innerHeight
      ) {
        found.push({
          top: box.top,
          left: box.left,
          width: box.width,
          height: box.height,
        });
      }
    }
    return found;
  }

  /** The control a selector finds, where it is drawn. */
  private find(selector: string): HTMLElement | null {
    for (const found of Array.from(
      this.document.querySelectorAll<HTMLElement>(selector),
    )) {
      const box = found.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        return found;
      }
    }
    return null;
  }

  private stopLooking(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.looks = LOOKS;
  }

  private unlisten(): void {
    const view = this.document.defaultView;
    view?.cancelAnimationFrame(this.frame);
    view?.removeEventListener('resize', this.again);
    view?.removeEventListener('scroll', this.again, true);
  }
}
