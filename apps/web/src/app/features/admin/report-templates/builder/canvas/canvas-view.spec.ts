import {
  STAGE_CHROME,
  firstBelow,
  foldOf,
  scaleOf,
  screensOf,
  zoomedBy,
} from './canvas-view';

describe('the view of the canvas', () => {
  it('is the fit until a zoom is chosen', () => {
    expect(scaleOf('FIT', 0.56)).toBe(0.56);
    expect(scaleOf(1, 0.56)).toBe(1);
  });

  it('steps in and out from what is shown, between a quarter and twice the size', () => {
    expect(zoomedBy('FIT', 0.56, 1)).toBe(0.67);
    expect(zoomedBy('FIT', 0.56, -1)).toBe(0.5);
    expect(zoomedBy(1, 0.56, 1)).toBe(1.25);
    expect(zoomedBy(2, 0.56, 1)).toBe(2);
    expect(zoomedBy(0.25, 0.56, -1)).toBe(0.25);
    expect(zoomedBy(0.67, 0.56, -1)).toBe(0.5);
  });

  it('puts the fold where the stage ends: the window less the bars of the stage', () => {
    expect(STAGE_CHROME).toBe(176);
    expect(foldOf(900)).toBe(724);
    expect(foldOf(100)).toBe(120);
  });

  it('counts the screens a page runs over, to a half', () => {
    expect(screensOf(700, 724)).toBeNull();
    expect(screensOf(730, 724)).toBeNull();
    expect(screensOf(1458, 724)).toBe('2');
    expect(screensOf(1100, 724)).toBe('1.5');
    expect(screensOf(2600, 724)).toBe('3.5');
  });

  it('finds the first block that begins below the fold, but never the first of the page', () => {
    const boxes = [
      { id: 'a', top: 0 },
      { id: 'b', top: 300 },
      { id: 'c', top: 800 },
      { id: 'd', top: 900 },
    ];
    expect(firstBelow(['a', 'b', 'c', 'd'], boxes, 724)).toBe('c');
    expect(firstBelow(['a', 'b'], boxes, 724)).toBeNull();
    expect(firstBelow(['c', 'd'], boxes, 724)).toBeNull();
    // In the order of the page: a block beside one that is above the fold stays.
    expect(firstBelow(['a', 'c', 'b', 'd'], boxes, 724)).toBe('d');
  });
});
