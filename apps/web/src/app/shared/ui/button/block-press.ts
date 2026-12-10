/**
 * Stops a press from reaching a control's own handlers while `blocked()` says so, and
 * tells `onBlocked` instead. It listens in the capture phase, so it runs before any
 * handler the screen has bound. Returns the function that removes the listener.
 */
export function blockPress(
  control: HTMLElement,
  blocked: () => boolean,
  onBlocked: () => void = () => undefined,
): () => void {
  const listener = (event: Event) => {
    if (!blocked()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    onBlocked();
  };
  control.addEventListener('click', listener, { capture: true });
  return () => control.removeEventListener('click', listener, { capture: true });
}
