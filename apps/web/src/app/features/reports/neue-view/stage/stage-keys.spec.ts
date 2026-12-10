import { type KeyHands, type KeyState, answerKey, keyAsk } from './stage-keys';

const state = (over: Partial<KeyState> = {}): KeyState => ({
  menu: false,
  ready: true,
  hasBody: true,
  runsOn: () => false,
  ...over,
});

function pressed(
  key: string,
  over: Partial<KeyState> = {},
  init: KeyboardEventInit = {},
) {
  const stage = document.createElement('dialog');
  document.body.appendChild(stage);
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  let asked: ReturnType<typeof keyAsk> = null;
  stage.addEventListener('keydown', (heard) => {
    asked = keyAsk(heard, stage, state(over));
  });
  stage.dispatchEvent(event);
  stage.remove();
  return { asked: asked as ReturnType<typeof keyAsk>, event };
}

describe('the keys of the stage', () => {
  it('turns the page on the arrows and on Page Up and Page Down', () => {
    expect(pressed('ArrowRight').asked).toEqual({
      ask: 'turn',
      way: 'forward',
    });
    expect(pressed('PageDown').asked).toEqual({ ask: 'turn', way: 'forward' });
    expect(pressed('ArrowLeft').asked).toEqual({ ask: 'turn', way: 'back' });
    expect(pressed('PageUp').asked).toEqual({ ask: 'turn', way: 'back' });
  });

  it('goes to either end of the deck on Home and End', () => {
    expect(pressed('Home').asked).toEqual({ ask: 'turn', way: 'first' });
    expect(pressed('End').asked).toEqual({ ask: 'turn', way: 'last' });
  });

  it('takes the key from the browser when it turns a page, and turns one page for a held key', () => {
    expect(pressed('ArrowRight').event.defaultPrevented).toBe(true);
    expect(pressed('ArrowRight', {}, { repeat: true }).asked).toBeNull();
  });

  it('closes the stage on Escape, and only the menu where the menu is open', () => {
    expect(pressed('Escape').asked).toEqual({ ask: 'shut' });
    expect(pressed('Escape', { menu: true }).asked).toEqual({ ask: 'menu' });
    expect(pressed('Escape', { ready: false }).asked).toEqual({ ask: 'shut' });
  });

  it('plays and pauses the story on P, once for a held key, and plays the entrance again on R', () => {
    expect(pressed('p').asked).toEqual({ ask: 'play' });
    expect(pressed('P').asked).toEqual({ ask: 'play' });
    expect(pressed('p', {}, { repeat: true }).asked).toBeNull();
    expect(pressed('r').asked).toEqual({ ask: 'replay' });
  });

  it('reads on down the page on Space and back up it with Shift', () => {
    expect(pressed(' ').asked).toEqual({ ask: 'read', repeat: false });
    expect(pressed(' ', {}, { shiftKey: true }).asked).toEqual({
      ask: 'read-back',
    });
  });

  it('scrolls the page on stage by the down and up arrows', () => {
    expect(pressed('ArrowDown').asked).toMatchObject({ ask: 'scroll' });
    expect(pressed('ArrowUp').asked).toMatchObject({ ask: 'scroll' });
    expect(pressed('ArrowDown', { hasBody: false }).asked).toBeNull();
  });

  it('leaves a key with a modifier, and every key but Escape before a page is asked for, to the browser', () => {
    expect(pressed('p', {}, { ctrlKey: true }).asked).toBeNull();
    expect(pressed('ArrowRight', {}, { metaKey: true }).asked).toBeNull();
    expect(pressed('ArrowRight', { ready: false }).asked).toBeNull();
    expect(pressed('x').asked).toBeNull();
  });

  it('hands what was asked to the stage', () => {
    const called: string[] = [];
    const hands: KeyHands = {
      shut: () => called.push('shut'),
      menu: () => called.push('menu'),
      replay: () => called.push('replay'),
      play: () => called.push('play'),
      read: () => called.push('read'),
      readBack: () => called.push('read-back'),
      scroll: (by) => called.push(`scroll ${by > 0 ? 'down' : 'up'}`),
      turn: (way) => called.push(`turn ${way}`),
    };
    for (const key of ['Escape', 'p', 'r', ' ', 'ArrowDown', 'End', 'x']) {
      answerKey(pressed(key).asked, hands);
    }
    expect(called).toEqual([
      'shut',
      'play',
      'replay',
      'read',
      'scroll down',
      'turn last',
    ]);
  });
});
