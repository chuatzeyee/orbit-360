// Plain functions over the document that the stage stands on: where a control stands
// and where it takes the pointer, which control lies at a point under a move, the one
// click of a press, the time the engine keeps, and the scrolling of a page.

/** Where a control stands now; null when it is no longer in the document, or stands outside the viewport. */
export const rectOf = (el: HTMLElement | null): DOMRect | null => {
  if (!el?.isConnected) {
    return null;
  }
  const rect = el.getBoundingClientRect();
  const outside =
    rect.bottom < 0 ||
    rect.right < 0 ||
    rect.top > window.innerHeight ||
    rect.left > window.innerWidth;
  return outside ? null : rect;
};

/** The time of the document's own timeline, which the engine's animations keep. */
export const now = (): number =>
  Number(document.timeline?.currentTime ?? performance.now());

/** What the document shows at a point; null where it cannot say (a document that lays nothing out). */
const shownAt = (x: number, y: number): Element | null =>
  typeof document.elementFromPoint === 'function'
    ? document.elementFromPoint(x, y)
    : null;

/** How far above and below its box a control takes the pointer: its sheet says so in these two lengths, and draws its pointer area by them. */
export const HIT_ABOVE = '--nv-hit-above';
export const HIT_BELOW = '--nv-hit-below';

/**
 * Where a control takes the pointer: its box, and above and below it what its sheet
 * says it adds (a segment of the strip is drawn thinner than it is pressed). Null for a
 * control that is not drawn, be it without a box or hidden in the box it keeps (the sign
 * of more below on a page that ends on the stage), and for one that takes no pointer at all.
 */
export function hitRect(
  control: HTMLElement,
): Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'> | null {
  const rect = control.getBoundingClientRect();
  const style = getComputedStyle(control);
  if (
    rect.width <= 0 ||
    style.getPropertyValue('visibility') === 'hidden' ||
    style.getPropertyValue('pointer-events') === 'none'
  ) {
    return null;
  }
  const more = (name: string): number =>
    parseFloat(style.getPropertyValue(name)) || 0;
  return {
    left: rect.left,
    right: rect.right,
    top: rect.top - more(HIT_ABOVE),
    bottom: rect.bottom + more(HIT_BELOW),
  };
}

/**
 * The control of `chrome` that a press at a point was meant for while a move draws
 * something else there: the button that takes the pointer at the point (where it
 * stands knows nothing of a clip) when what the document shows there is not the chrome
 * itself. Null when no button stands there, or when the chrome already takes the press.
 */
export function coveredControl(
  stage: HTMLElement,
  chrome: string,
  x: number,
  y: number,
): HTMLElement | null {
  const under = Array.from(
    stage.querySelectorAll<HTMLElement>(`${chrome} button`),
  ).find((button) => {
    const hit = hitRect(button);
    return (
      hit !== null &&
      x >= hit.left &&
      x <= hit.right &&
      y >= hit.top &&
      y <= hit.bottom
    );
  });
  return under && !shownAt(x, y)?.closest(chrome) ? under : null;
}

/** The control of `chrome` the document shows at a point: one that takes no pointer there is not shown. */
export const controlAt = (
  chrome: string,
  x: number,
  y: number,
): HTMLElement | null =>
  shownAt(x, y)?.closest<HTMLElement>(`${chrome} button`) ?? null;

/** Whether a click is one a pointer made: the click of a key, and one sent to a control by script, count no press. */
export const byPointer = (event: Event): boolean =>
  event instanceof MouseEvent && event.detail > 0;

/** What the stage keeps of the press that is down, or was last down. */
export interface Press {
  /** A new press is down, answered by a click of the stage's own or not. The press before it is over, whether or not the browser made a click of it. */
  readonly down: (answered: boolean) => void;
  /** The stage presses the control of `chrome` shown at a point for the press it answered, as a pointer on it at rest does: the control takes the focus, and one click. */
  readonly send: (chrome: string, x: number, y: number) => void;
  /** Hears every click and every mousedown of the stage on its way down, before any control does. */
  readonly click: (event: Event) => void;
  /** The stage is open: it hears by `click` from now on. */
  readonly hear: (stage: HTMLElement) => void;
  /** The stage has closed, or is gone: it hears no more. A press it answered that may still be down is heard on the document from here on, until the next press. */
  readonly leave: (stage: HTMLElement) => void;
}

/** Heard on the way down, before what the event is sent to hears it. */
const DOWN = { capture: true } as const;
/** What the browser makes of a press by itself: the mousedown, by which the focus goes to what is shown at the point, and the click. */
const OWN = ['mousedown', 'click'] as const;

/**
 * One press is one click. What the browser itself makes of a press the stage has
 * answered is stopped on its way down. Its click: by mouse it reaches no control, but
 * when a finger lifts it goes to whatever is shown there by then, which is the control
 * a second time. Its mousedown, once the stage has pressed the control: a finger's
 * comes at the lift and would take the focus from where that press put it (a mouse's
 * comes with the press, and is left alone). A finger held on Close lifts when the stage
 * has gone, and both then fall on the page under it, so a press not yet spent is heard
 * on the document until the next press begins.
 */
export function onePress(): Press {
  let answered = false;
  let sent = false;
  let under = false;
  const click = (event: Event): void => {
    const last = event.type === 'click';
    if (answered && byPointer(event) && (last || sent)) {
      answered = !last;
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const over = (): void => {
    answered = false;
    under = false;
    OWN.forEach((type) => document.removeEventListener(type, click, DOWN));
    document.removeEventListener('pointerdown', over, DOWN);
  };
  return {
    down: (by) => {
      answered = by;
      sent = false;
    },
    send: (chrome, x, y) => {
      const control = controlAt(chrome, x, y);
      sent = true;
      control?.focus({ preventScroll: true });
      control?.click();
    },
    click,
    hear: (stage) =>
      OWN.forEach((type) => stage.addEventListener(type, click, DOWN)),
    leave: (stage) => {
      OWN.forEach((type) => stage.removeEventListener(type, click, DOWN));
      if (answered && !under) {
        under = true;
        OWN.forEach((type) => document.addEventListener(type, click, DOWN));
        document.addEventListener('pointerdown', over, DOWN);
      }
    },
  };
}

/** Scrolls a page down by `top` pixels, or up by a negative number of them. */
export function scrollDown(
  body: HTMLElement,
  top: number,
  smooth: boolean,
): void {
  if (typeof body.scrollBy === 'function') {
    body.scrollBy({ top, behavior: smooth ? 'smooth' : 'auto' });
  } else {
    body.scrollTop += top;
  }
}
