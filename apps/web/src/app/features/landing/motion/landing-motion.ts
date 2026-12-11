// The motion of the front door, which is the reel's: one engine over the page, every
// section entered once as it comes into the window, its field opened by one of the
// reel's page turns, and the ring unrolled into the strip by the scroll. Nothing is
// hidden to wait for motion unless motion is about to play: without script, without an
// observer and under reduced motion every part of the page simply stands.
import { drawnFace } from '../../../core/type/drawn-face';
import type {
  Bar,
  NeueEngine,
} from '../../reports/neue-view/engine/engine.contract';
import { windowOf } from '../../reports/neue-view/engine/move';
import { measureRing } from '../../reports/neue-view/takeover/ring';
import { LANDING_KINDS } from './landing-kinds';
import {
  flights,
  scrubLength,
  scrubRange,
  scrubShare,
  ticksRead,
  FLIGHT,
} from './ring-scrub';

/** The class of a section whose parts wait out of sight for their entrance. */
export const ARMED = 'lp-armed';
/** The longest the first entrance waits for the display face. */
const FACE_WAIT = 250;
/** The class of a section whose field has finished opening. */
export const TURNED = 'lp-turned';
/** How far up the window a section's top has come when it is entered. */
const ENTER_AT = '0px 0px -18% 0px';
/** How much of the hero is left in the window when the bar comes on, where no ring flies. */
const BAR_AT = 72;

export interface LandingParts {
  readonly root: HTMLElement;
  /** The strip under the top of the window. */
  readonly strip: HTMLElement;
  readonly engine: NeueEngine;
  /** The bar that follows the reader once the hero has gone, where the page has one. */
  readonly bar?: HTMLElement | null;
}

type Turn = 'wipe' | 'split';

export class LandingMotion {
  private readonly sections: readonly HTMLElement[];
  private readonly entered = new WeakSet<HTMLElement>();
  /** The sections the keyboard has reached. */
  private readonly focused = new WeakSet<HTMLElement>();
  private readonly observer: IntersectionObserver | null;
  private scrub: {
    readonly animations: readonly Animation[];
    readonly range: { readonly from: number; readonly to: number };
    readonly ring: HTMLElement;
  } | null = null;
  private frame = 0;
  private gone = false;
  private readonly onScroll = (): void => {
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.read();
      });
    }
  };
  /** The keyboard has reached a section that still waits: it stands at once, whole, so that what has the focus is seen. */
  private readonly onFocus = (event: FocusEvent): void => {
    const section = (event.target as Element | null)?.closest?.<HTMLElement>(
      '.lp-s',
    );
    if (!section || this.focused.has(section)) {
      return;
    }
    this.focused.add(section);
    if (this.entered.has(section)) {
      // Its entrance may still be holding what now has the focus out of sight: it ends here.
      this.parts.engine.settle(section);
    } else {
      this.entered.add(section);
      this.observer?.unobserve(section);
      section.classList.remove(ARMED);
      section.classList.add(TURNED);
    }
  };
  private readonly onResize = (): void => {
    this.rig();
    this.read();
  };
  /** The page grows after it is first drawn (a face arrives, the service answers, a part is fetched): the ring's flight is laid out again each time. */
  private readonly sized: ResizeObserver | null;
  private sizing = 0;

  constructor(private readonly parts: LandingParts) {
    const { root, engine } = parts;
    this.sections = Array.from(root.querySelectorAll<HTMLElement>('.lp-s'));
    const moving =
      !engine.reduced() &&
      typeof IntersectionObserver === 'function' &&
      typeof root.animate === 'function';
    root.classList.toggle('lp-still', !moving);
    this.observer = moving
      ? new IntersectionObserver(
          (entries) =>
            entries
              .filter((entry) => entry.isIntersecting)
              .forEach((entry) => this.enter(entry.target as HTMLElement)),
          { rootMargin: ENTER_AT },
        )
      : null;
    if (moving) {
      this.sections.forEach((section) => section.classList.add(ARMED));
      void this.face().then(() => {
        if (!this.gone) {
          this.sections.forEach((section) => this.observer?.observe(section));
          // Whatever stands in the window at arrival is entered at once, the hero first.
          this.sections
            .filter(inWindow)
            .forEach((section) => this.enter(section));
        }
      });
      this.rig();
    }
    this.sized =
      moving && typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            if (!this.sizing) {
              this.sizing = requestAnimationFrame(() => {
                this.sizing = 0;
                this.onResize();
              });
            }
          })
        : null;
    this.sized?.observe(root);
    if (moving) {
      root.addEventListener('focusin', this.onFocus);
    }
    addEventListener('scroll', this.onScroll, { passive: true });
    addEventListener('resize', this.onResize, { passive: true });
    this.read();
  }

  /** Whether anything on the page moves. */
  moves(): boolean {
    return this.observer !== null;
  }

  /** Plays the entrance of a part of the page again, as it stands now. A section still waiting is left to its own entrance. */
  replay(part: HTMLElement): void {
    if (this.gone || part.closest(`.${ARMED}`)) {
      return;
    }
    this.parts.engine.enter(part, { kinds: LANDING_KINDS });
  }

  /** Opens a window on a part by one of the reel's page turns. Nothing under reduced motion. */
  turn(part: HTMLElement, kind: 'rise' | 'wipe' | 'split' | 'cut'): void {
    if (this.gone || !this.moves()) {
      return;
    }
    const { t } = this.parts.engine;
    windowOf(part, kind, { duration: t.stage, easing: t.travel });
  }

  destroy(): void {
    this.gone = true;
    this.observer?.disconnect();
    this.sized?.disconnect();
    if (this.sizing) {
      cancelAnimationFrame(this.sizing);
    }
    this.parts.root.removeEventListener('focusin', this.onFocus);
    removeEventListener('scroll', this.onScroll);
    removeEventListener('resize', this.onResize);
    if (this.frame) {
      cancelAnimationFrame(this.frame);
    }
    this.scrub?.animations.forEach((animation) => animation.cancel());
    this.scrub = null;
  }

  /** The display face at the weights the first screen sets, or a short wait, whichever is first. */
  private face(): Promise<void> {
    const fonts = this.parts.root.ownerDocument.fonts as
      | FontFaceSet
      | undefined;
    if (typeof fonts?.load !== 'function') {
      return Promise.resolve();
    }
    const family = getComputedStyle(this.parts.root)
      .getPropertyValue('--font-display')
      .trim();
    const loads = [100, 400].map((weight) =>
      fonts.load(`${weight} 1em ${drawnFace(fonts, family)}`),
    );
    return new Promise<void>((resolve) => {
      const cap = setTimeout(resolve, FACE_WAIT);
      void Promise.allSettled(loads).then(() => {
        clearTimeout(cap);
        resolve();
      });
    });
  }

  private enter(section: HTMLElement): void {
    if (this.entered.has(section)) {
      return;
    }
    this.entered.add(section);
    this.observer?.unobserve(section);
    const { engine } = this.parts;
    const { t } = engine;
    const field = section.querySelector<HTMLElement>(':scope > .lp-field');
    const turn = section.dataset['turn'] as Turn | undefined;
    // Disarmed in the frame its entrance starts: what was hidden is held by the entrance from here.
    section.classList.remove(ARMED);
    if (field && turn === 'wipe') {
      windowOf(field, 'wipe', { duration: t.stage, easing: t.travel });
    } else if (field && turn === 'split') {
      // The reel's split opens from the middle line; on a page read downwards it opens from the middle column, where it is seen.
      field.animate(
        { clipPath: ['inset(0 50% 0 50%)', 'inset(0 0 0 0)'] },
        { duration: t.stage, easing: t.travel },
      );
    }
    engine.after(turn ? t.stage : 0, () => section.classList.add(TURNED));
    engine.enter(section, {
      kinds: LANDING_KINDS,
      // Under a turn the words wait until the field has all but covered the section.
      base: turn ? t.long : 0,
      clear: turn ? t.back : 0,
    });
  }

  /** Builds the ring's flight to the strip from the page as it is laid out now. */
  private rig(): void {
    if (this.gone) {
      return;
    }
    this.scrub?.animations.forEach((animation) => animation.cancel());
    this.scrub = null;
    const { root, engine } = this.parts;
    const ring = root.querySelector<HTMLElement>('.lp-hero .nv-ring');
    if (!ring || !this.moves()) {
      return;
    }
    ring.classList.remove('lp-ring--away');
    const seen = measureRing(ring);
    // The ring as it lies with the page at its top.
    const box = { ...seen, cy: seen.cy + scrollY };
    const bars = box.ticks.map(({ index }) => engine.tickBar(index));
    if (bars.some((bar) => bar === null)) {
      return;
    }
    const range = scrubRange(box.cy, innerHeight);
    const animations = flights(box, bars as readonly Bar[], range.to).map(
      ({ el, frames }, i) => {
        const animation = el.animate(frames, {
          duration: FLIGHT.each,
          delay: i * FLIGHT.gap,
          endDelay: (box.ticks.length - 1 - i) * FLIGHT.gap,
          easing: engine.t.travel,
          fill: 'both',
        });
        animation.pause();
        return animation;
      },
    );
    this.scrub = { animations, range, ring };
  }

  /** One read of the scroll: the ring's flight, the strip's fill and the field the strip lies over. */
  private read(): void {
    if (this.gone) {
      return;
    }
    const { root, strip, bar } = this.parts;
    const scroll = scrollY;
    // Where nothing flies, the strip and the bar come on once the hero has all but gone.
    const first = this.sections[0]?.getBoundingClientRect();
    let unrolled = !!first && first.bottom <= BAR_AT;
    if (this.scrub) {
      const { animations, range, ring } = this.scrub;
      const share = scrubShare(scroll, range);
      const time = share * scrubLength(animations.length);
      animations.forEach((animation) => (animation.currentTime = time));
      ring.style.setProperty('--lp-away', share.toFixed(3));
      ring.classList.toggle('lp-ring--away', share >= 1);
      unrolled = share >= 1;
    }
    strip.classList.toggle('lp-strip--on', unrolled);
    bar?.classList.toggle('lp-bar--on', unrolled);

    const ticks = Array.from(strip.querySelectorAll<HTMLElement>('.nv-tick'));
    const page = root.getBoundingClientRect();
    const length = page.height - innerHeight;
    const read = length > 0 ? Math.min(1, Math.max(0, -page.top / length)) : 0;
    const done = ticksRead(read, ticks.length);
    ticks.forEach((tick, i) => tick.classList.toggle('lp-is-read', i < done));
  }
}

function inWindow(section: HTMLElement): boolean {
  const { top, bottom } = section.getBoundingClientRect();
  return top < innerHeight * 0.82 && bottom > 0;
}
