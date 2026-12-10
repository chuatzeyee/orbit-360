/** Whether the person has asked their system for less motion. */
export function prefersReducedMotion(view: Window | null): boolean {
  return (
    view?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
  );
}

/**
 * After a move between sections, what is now shown is brought to the top of the
 * window, smoothly unless less motion is asked for, and `focus` then takes keyboard
 * focus without a second scroll. Focus alone scrolls only as far as the browser
 * thinks needed, which leaves a rater who pressed "Continue" at the foot of a long
 * section looking at the foot of the next one.
 */
export function bringToTop(
  target: HTMLElement | null | undefined,
  focus: HTMLElement | null | undefined = target,
): void {
  if (!target) {
    return;
  }
  const reduce = prefersReducedMotion(target.ownerDocument.defaultView);
  target.scrollIntoView?.({
    block: 'start',
    behavior: reduce ? 'auto' : 'smooth',
  });
  focus?.focus({ preventScroll: true });
}
