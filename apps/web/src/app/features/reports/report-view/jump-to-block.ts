/**
 * Moves to a block of a report without touching the address, and takes focus to its
 * heading. A chip that names a part leads to the part's heading.
 */
export function jumpToBlock(
  host: HTMLElement,
  event: Event,
  index: number,
): void {
  event.preventDefault();
  const target =
    host.querySelector<HTMLElement>(`[data-part="${index}"]`) ??
    host.querySelector<HTMLElement>(`[data-block="${index}"]`);
  if (!target) {
    return;
  }
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  const heading = target.querySelector<HTMLElement>('h2') ?? target;
  heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
}
