// The keys of the stage, read into what they ask. Heard on the document while the
// dialog is open: a scene that left with the focus must not leave them dead. Reading a
// key prevents the browser's own answer where the stage takes the key, and nothing else:
// the stage does what is asked.
import {
  ARROW_STEP,
  CONTROL,
  FORWARD,
  KEYS,
  LIVE_CHROME,
  OWN_ARROWS,
} from './stage-parts';

export type KeyAsk =
  | { readonly ask: 'shut' | 'menu' | 'replay' | 'play' }
  /** Space: read on down the page, then turn it; a held Space turns none. */
  | { readonly ask: 'read'; readonly repeat: boolean }
  /** Shift and Space: back up the page by most of its height. */
  | { readonly ask: 'read-back' }
  /** An arrow: the page scrolls by a step. */
  | { readonly ask: 'scroll'; readonly by: number; readonly repeat: boolean }
  | {
      readonly ask: 'turn';
      readonly way: 'forward' | 'back' | 'first' | 'last';
    };

export interface KeyState {
  /** Whether the Pages menu is open: Escape is then its own. */
  readonly menu: boolean;
  /** Whether a page has been asked for: before that only Escape is answered. */
  readonly ready: boolean;
  /** Whether a scene is on stage to scroll. */
  readonly hasBody: boolean;
  /** Whether more of the page on stage remains below what is shown. */
  readonly runsOn: () => boolean;
}

export function keyAsk(
  event: KeyboardEvent,
  stage: HTMLElement,
  state: KeyState,
): KeyAsk | null {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return null;
  }
  const target = event.target instanceof Element ? event.target : null;
  const dialog = target?.closest('dialog');
  if (dialog && dialog !== stage) {
    // Another open dialog's key: a prevented Escape here would stop the browser closing it.
    return null;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    // The menu's own Escape: it closes, and Neue stays.
    return { ask: state.menu ? 'menu' : 'shut' };
  }
  if (
    event.repeat &&
    event.key === 'Enter' &&
    target?.closest(`${LIVE_CHROME} button`)
  ) {
    // A held Enter is one press: the browser would click the control again at every repeat.
    event.preventDefault();
    return null;
  }
  const way = KEYS[event.key];
  if (!way || !state.ready) {
    return null;
  }
  if (way === 'replay') {
    return { ask: 'replay' };
  }
  if (way === 'play') {
    return event.repeat ? null : { ask: 'play' };
  }
  if (way === 'on') {
    // The forward control holds the focus after every turn by a key, so there Space
    // still reads on while more of the page remains; at the page's end, and on every
    // other control, the press is the control's own. With Shift it reads back up the
    // page, and turns none.
    const control = target?.closest(CONTROL);
    const up = event.shiftKey;
    if (!control || (control.matches(FORWARD) && (up || state.runsOn()))) {
      event.preventDefault();
      return up ? { ask: 'read-back' } : { ask: 'read', repeat: event.repeat };
    }
    return null;
  }
  if (way === 'down' || way === 'up') {
    // The page on stage scrolls whatever holds the focus, which rests on the forward
    // control; an arrow something else answered, or a field's own, is left alone.
    if (
      state.hasBody &&
      !event.defaultPrevented &&
      !target?.closest(OWN_ARROWS)
    ) {
      event.preventDefault();
      return {
        ask: 'scroll',
        by: way === 'down' ? ARROW_STEP : -ARROW_STEP,
        repeat: event.repeat,
      };
    }
    return null;
  }
  event.preventDefault();
  // A held key turns one page.
  return event.repeat ? null : { ask: 'turn', way };
}

/** What the stage does for each thing a key asks. */
export interface KeyHands {
  readonly shut: () => void;
  readonly menu: () => void;
  readonly replay: () => void;
  readonly play: () => void;
  readonly read: (repeat: boolean) => void;
  readonly readBack: () => void;
  readonly scroll: (by: number, repeat: boolean) => void;
  readonly turn: (way: 'forward' | 'back' | 'first' | 'last') => void;
}

/** Hands what a key asked to the stage. */
export function answerKey(asked: KeyAsk | null, hands: KeyHands): void {
  switch (asked?.ask) {
    case 'shut':
      return hands.shut();
    case 'menu':
      return hands.menu();
    case 'replay':
      return hands.replay();
    case 'play':
      return hands.play();
    case 'read':
      return hands.read(asked.repeat);
    case 'read-back':
      return hands.readBack();
    case 'scroll':
      return hands.scroll(asked.by, asked.repeat);
    case 'turn':
      return hands.turn(asked.way);
  }
}
