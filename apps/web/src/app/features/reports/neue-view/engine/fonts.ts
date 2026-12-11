// The wait for the stage's faces, so that no title wraps again in flight. The wait is capped at one long beat, and is nothing where the document has no
// font set at all (the unit runner's).
import { drawnFace } from '../../../../core/type/drawn-face';
import type { MotionTokens } from './engine.contract';

/**
 * Resolves when the stage's display and body faces at its weights are loaded, or after
 * `t.long`, whichever is first; at once where `document.fonts` is missing. Never rejects.
 */
export function fontsReady(stage: HTMLElement, t: MotionTokens): Promise<void> {
  const fonts = stage.ownerDocument.fonts as FontFaceSet | undefined;
  if (typeof fonts?.load !== 'function') {
    return Promise.resolve();
  }
  const style = getComputedStyle(stage);
  const display = {
    weight:
      style.getPropertyValue('--nv-display-weight').trim() || style.fontWeight,
    family: style.getPropertyValue('--font-display').trim(),
  };
  const body = { weight: style.fontWeight, family: style.fontFamily };
  const size = style.fontSize || '1em';
  const loads = [display, body]
    .filter(({ family }) => family !== '')
    .map(({ weight, family }) =>
      // One family, the one that is drawn: a wait on the list would fetch all of it.
      fonts.load(`${weight || 'normal'} ${size} ${drawnFace(fonts, family)}`),
    );
  return new Promise<void>((resolve) => {
    const cap = setTimeout(resolve, t.long);
    void Promise.allSettled(loads).then(() => {
      clearTimeout(cap);
      resolve();
    });
  });
}
