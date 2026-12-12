import type {
  KindContext,
  MotionTokens,
} from '../../reports/neue-view/engine/engine.contract';
import { curve } from '../../reports/neue-view/engine/tokens';
import { SETUP_KINDS } from './setup-kinds';

/** Tokens no two of which are alike, so that a number written by hand cannot pass for one. */
const T: MotionTokens = {
  micro: 101,
  exit: 103,
  short: 107,
  long: 109,
  back: 113,
  line: 127,
  stage: 131,
  draw: 137,
  dwell: 139,
  step: 8,
  fade: 149,
  arrive: 'cubic-bezier(0.11, 1, 0.3, 1)',
  leave: 'cubic-bezier(0.71, 0, 0.84, 0)',
  travel: 'cubic-bezier(0.61, 0, 0.35, 1)',
  spring: 'cubic-bezier(0.31, 1.45, 0.5, 1)',
};
const TIMES = [T.micro, T.exit, T.short, T.long, T.back, T.line, T.stage, T.draw];
const CURVES = [T.arrive, T.leave, T.travel, T.spring];
const MOVED = new Set(['opacity', 'transform', 'offset', 'easing']);

interface Played {
  readonly frames: Keyframe[] | PropertyIndexedKeyframes;
  readonly options: KeyframeAnimationOptions;
}

function context(played: Played[]): KindContext {
  const raw: KindContext['raw'] = (el, frames, options) => {
    if (el) {
      played.push({ frames, options });
    }
  };
  return {
    t: T,
    travel: curve(T.travel),
    base: 0,
    clear: 0,
    raw,
    add: raw,
    carried: () => false,
    later: () => undefined,
    tickBar: () => null,
    origin: null,
  };
}

/** A part of a step with everything a kind might look for inside it. */
function part(): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = `
    <i class="wz-orb"></i><i class="wz-orb"></i><i class="wz-planet"></i>
    <svg class="wz-clasp"></svg><svg class="wz-clasp"></svg><i class="wz-guarded"></i>
    <svg class="layer"></svg><svg class="layer"></svg><svg class="layer"></svg><span class="centre"></span>
    <i class="wz-hub"></i><i class="wz-mr"></i><i class="wz-mr"></i><i class="wz-fly"></i><i class="wz-fly"></i>
    <div class="wz-tier"><i class="wz-trunk"></i><i class="wz-rail"></i><b class="wz-lab"></b><i class="wz-bead"></i><i class="wz-bead"></i></div>
    <div class="wz-tier"><i class="wz-trunk"></i><i class="wz-rail"></i><b class="wz-lab"></b><i class="wz-bead"></i></div>
  `;
  // A ring and a rail with a size, as a browser would lay them out.
  for (const sized of Array.from(el.querySelectorAll('.wz-mr, .wz-rail'))) {
    sized.getBoundingClientRect = () =>
      ({ left: 10, top: 20, width: 40, height: 40 }) as DOMRect;
  }
  document.body.append(el);
  return el;
}

describe('the entrances of the set-up', () => {
  afterEach(() => document.body.replaceChildren());

  for (const [name, kind] of Object.entries(SETUP_KINDS)) {
    describe(name, () => {
      const play = (): { played: Played[]; end: number } => {
        const played: Played[] = [];
        const el = part();
        const ctx = context(played);
        const end = kind.plan(el, 0, ctx, kind.measure?.(el, ctx));
        return { played, end };
      };

      it('plays something, and says when it ends', () => {
        const { played, end } = play();

        expect(played.length).toBeGreaterThan(0);
        expect(end).toBeGreaterThan(0);
      });

      it('is timed by the tokens alone: every length is a token, and every curve', () => {
        for (const { options } of play().played) {
          expect(TIMES).toContain(options.duration);
          if (options.easing !== undefined) {
            expect(CURVES).toContain(options.easing);
          }
        }
      });

      it('moves by transform and opacity and by nothing else', () => {
        for (const { frames } of play().played) {
          const keys = Array.isArray(frames)
            ? frames.flatMap((frame) => Object.keys(frame))
            : Object.keys(frames);
          expect(keys.filter((key) => !MOVED.has(key))).toEqual([]);
        }
      });
    });
  }
});
