import { TOKENS } from '../testing/scene.testing';
import { SHAPE, clearShare, leadOf } from './shape';
import { curve } from './tokens';

const STAGE = { width: 1000, height: 800 };
const rect = (left: number, top: number, width: number, height: number) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }) as DOMRect;

describe('the shape of a move', () => {
  it('names the shares in one place', () => {
    expect(SHAPE).toEqual({
      clearMin: 0.2,
      clearMax: 0.72,
      leadWhenTitleCarried: 0.6,
      wipeTitleShare: 0.3,
      pairStaggerMost: 6,
      titleBy: 5 / 6,
    });
  });

  describe('clearShare', () => {
    it('for a rise, is how far the edge has come up when it passes under the title', () => {
      expect(clearShare('rise', rect(100, 200, 400, 120), STAGE)).toBeCloseTo(
        (800 - 320) / 800,
      );
    });

    it('for a split, is how far the opening has grown when it reaches the top of the title', () => {
      expect(clearShare('split', rect(100, 200, 400, 120), STAGE)).toBeCloseTo(
        (400 - 200) / 400,
      );
      expect(clearShare('split', rect(100, 560, 400, 120), STAGE)).toBeCloseTo(
        (560 - 400) / 400,
      );
    });

    it('for a wipe, is how far the edge has gone when it has passed the start of the title', () => {
      // A narrow title is passed whole; a wide one for three tenths of the stage.
      expect(clearShare('wipe', rect(100, 200, 200, 120), STAGE)).toBeCloseTo(
        (100 + 200) / 1000,
      );
      expect(clearShare('wipe', rect(100, 200, 700, 120), STAGE)).toBeCloseTo(
        (100 + 300) / 1000,
      );
    });

    it('is held between a fifth and nearly three quarters of the way', () => {
      expect(clearShare('rise', rect(0, 700, 400, 90), STAGE)).toBe(0.2);
      expect(clearShare('rise', rect(0, 20, 400, 40), STAGE)).toBe(0.72);
      expect(clearShare('wipe', rect(900, 0, 400, 40), STAGE)).toBe(0.72);
      expect(clearShare('split', rect(0, 390, 400, 40), STAGE)).toBe(0.2);
    });
  });

  describe('leadOf', () => {
    const travel = curve(TOKENS.travel);

    it('waits until a carried title is nearly home', () => {
      expect(leadOf(TOKENS, travel, 0.3, true)).toBeCloseTo(720 * 0.6);
    });

    it('follows the edge otherwise: when the travel curve has gone that share of its way', () => {
      expect(leadOf(TOKENS, travel, 0.5, false)).toBeCloseTo(720 * 0.5, 0);
      expect(leadOf(TOKENS, travel, 0.3, false)).toBeCloseTo(
        720 * travel.when(0.3),
      );
    });
  });
});
