// A wait on the document's own timeline, so that it keeps step with the animations
// (and slows with them when they are slowed); by the clock where the document has no
// timeline.

export interface Wait {
  cancel(): void;
}

/** Runs `run` once, `ms` from now, unless it is cancelled first. */
export function after(ms: number, run: () => void): Wait {
  if (typeof Animation !== 'function' || typeof KeyframeEffect !== 'function') {
    const id = setTimeout(run, ms);
    return { cancel: () => clearTimeout(id) };
  }
  const timer = new Animation(
    new KeyframeEffect(null, null, { duration: Math.max(1, ms) }),
  );
  timer.onfinish = run;
  timer.play();
  return {
    cancel: () => {
      timer.onfinish = null;
      timer.cancel();
    },
  };
}
