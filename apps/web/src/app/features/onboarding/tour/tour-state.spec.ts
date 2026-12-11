import {
  CLOSED,
  back,
  begin,
  countOf,
  isFirst,
  isLast,
  isOpen,
  markOf,
  next,
  opensUnasked,
  dockAt,
  placeBubble,
  skip,
} from './tour-state';

const MARKS = [
  { target: '#a', label: 'Steps in order' },
  { target: '#b', label: 'Start from a starter' },
  { target: '#c', label: 'Save any time' },
];
const all = () => true;

describe('a walkthrough', () => {
  it('opens on the first mark', () => {
    const state = begin(MARKS, all);

    expect(isOpen(state)).toBe(true);
    expect(markOf(state)?.label).toBe('Steps in order');
    expect(isFirst(state)).toBe(true);
    expect(countOf(state)).toBe('1 of 3');
  });

  it('leaves out a mark whose control is not on the page', () => {
    const state = begin(MARKS, (target) => target !== '#b');

    expect(state.marks.map((mark) => mark.target)).toEqual(['#a', '#c']);
    expect(countOf(state)).toBe('1 of 2');
  });

  it('stays closed where no control is on the page', () => {
    expect(begin(MARKS, () => false)).toBe(CLOSED);
    expect(isOpen(CLOSED)).toBe(false);
    expect(markOf(CLOSED)).toBeNull();
    expect(countOf(CLOSED)).toBe('');
  });

  it('shows five marks at most', () => {
    const many = Array.from({ length: 8 }, (_, n) => ({ target: `#m${n}`, label: `Mark ${n}` }));

    expect(begin(many, all).marks).toHaveLength(5);
  });

  it('goes on with Next and closes after the last', () => {
    let state = begin(MARKS, all);
    state = next(state);
    expect(countOf(state)).toBe('2 of 3');
    expect(isFirst(state)).toBe(false);
    state = next(state);
    expect(isLast(state)).toBe(true);
    state = next(state);
    expect(isOpen(state)).toBe(false);
    expect(next(state)).toBe(state);
  });

  it('goes back one mark, and no further than the first', () => {
    let state = next(begin(MARKS, all));
    state = back(state);
    expect(countOf(state)).toBe('1 of 3');
    expect(back(state)).toBe(state);
    expect(back(CLOSED)).toBe(CLOSED);
  });

  it('closes on Skip from any mark', () => {
    expect(isOpen(skip())).toBe(false);
  });
});

describe('opening unasked', () => {
  it('opens the first time', () => {
    expect(opensUnasked('cycle', [], false)).toBe(true);
    expect(opensUnasked('cycle', ['survey-editor'], false)).toBe(true);
  });

  it('does not open a second time', () => {
    expect(opensUnasked('cycle', ['cycle'], false)).toBe(false);
  });

  it('never opens where guides are off or nobody is signed in', () => {
    expect(opensUnasked('cycle', [], true)).toBe(false);
  });
});

describe('where the label stands', () => {
  const window = { width: 393, height: 659 };
  const bubble = { width: 260, height: 120 };
  const overlaps = (target: { top: number; left: number; width: number; height: number }) => {
    const at = placeBubble(target, bubble, window);
    const x = Math.min(target.left + target.width, at.left + bubble.width) - Math.max(target.left, at.left);
    const y = Math.min(target.top + target.height, at.top + bubble.height) - Math.max(target.top, at.top);
    return x > 0 && y > 0;
  };

  it('stands under a control near the top', () => {
    const target = { top: 80, left: 16, width: 200, height: 44 };
    const at = placeBubble(target, bubble, window);

    expect(at.side).toBe('under');
    expect(at.top).toBe(80 + 44 + 12);
    expect(overlaps(target)).toBe(false);
  });

  it('stands over a control near the foot, such as a bar of buttons', () => {
    const target = { top: 590, left: 16, width: 361, height: 48 };
    const at = placeBubble(target, bubble, window);

    expect(at.side).toBe('over');
    expect(at.top + bubble.height).toBeLessThanOrEqual(590 - 12);
    expect(overlaps(target)).toBe(false);
  });

  it('keeps inside the window at either side', () => {
    expect(placeBubble({ top: 80, left: 0, width: 44, height: 44 }, bubble, window).left).toBe(8);
    expect(placeBubble({ top: 80, left: 349, width: 44, height: 44 }, bubble, window).left).toBe(393 - 8 - 260);
  });

  it('never covers a control of ordinary size anywhere on a phone', () => {
    for (let top = 0; top <= 615; top += 15) {
      expect(overlaps({ top, left: 40, width: 180, height: 44 })).toBe(false);
    }
  });

  it('stands beside a target as tall as the window, never on it', () => {
    const tall = { top: 56, left: 0, width: 230, height: 840 };
    const at = placeBubble(tall, { width: 280, height: 100 }, { width: 1440, height: 900 });
    expect(at.left).toBe(242);
    expect(at.top).toBe(56);
    const atRight = placeBubble(
      { top: 56, left: 1100, width: 340, height: 840 },
      { width: 280, height: 100 },
      { width: 1440, height: 900 },
    );
    expect(atRight.left).toBe(1100 - 12 - 280);
  });

  it('takes the side that lies on the least of what stands round the control', () => {
    const desk = { width: 1440, height: 900 };
    const target = { top: 300, left: 400, width: 300, height: 48 };
    const below = { top: 360, left: 400, width: 300, height: 200 };
    const above = { top: 150, left: 400, width: 300, height: 140 };

    expect(placeBubble(target, bubble, desk).side).toBe('under');
    expect(placeBubble(target, bubble, desk, [below]).side).toBe('over');
    expect(placeBubble(target, bubble, desk, [below, above]).side).toBe('right');
  });
});

describe('the label docked on a phone', () => {
  const phone = { height: 852 };

  it('stays at the foot while the control is clear of it', () => {
    expect(dockAt({ top: 90, left: 16, width: 361, height: 60 }, phone, 150, 76)).toBe('foot');
  });

  it('goes to the head for a control that could not be brought clear of the foot', () => {
    expect(dockAt({ top: 720, left: 16, width: 361, height: 60 }, phone, 150, 76)).toBe('head');
  });

  it('stays at the foot for a control taller than the room between', () => {
    expect(dockAt({ top: 40, left: 16, width: 361, height: 780 }, phone, 150, 76)).toBe('foot');
  });
});
