import { roundHalfUp } from '@orbit360/contract';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../../report-template/standard-template';
import { gapOf } from './layout-gaps';

/** The gap between self and others on the figures as shown. */

const gap = STANDARD_REPORT_TEMPLATE_DEFINITION.gap;

describe('gapOf', () => {
  it('self 4.5 and others 3.2 at a threshold of 1.0: a label line with both figures and the direction, no full stop', () => {
    expect(gapOf('4.5', '3.2', 1, gap)).toEqual({
      direction: 'SELF_ABOVE',
      text: '1.3',
      words: 'Others rate it lower.',
      line: "Self-rating 4.5 is 1.3 higher than others' average of 3.2",
    });
  });

  it('a gap of 0.9 is no gap', () => {
    expect(gapOf('4.1', '3.2', 1, gap)).toBeNull();
  });

  it('self below others, with the template’s words for self below', () => {
    expect(gapOf('3.0', '4.3', 1, gap)).toEqual({
      direction: 'SELF_BELOW',
      text: '1.3',
      words: 'Others rate it higher.',
      line: "Self-rating 3.0 is 1.3 lower than others' average of 4.3",
    });
  });

  it('a gap of exactly the threshold is listed', () => {
    expect(gapOf('4.2', '3.2', 1, gap)?.text).toBe('1.0');
  });

  it('the gap is tested on the figures as shown: 13 ÷ 4 shows 3.3, so self 4.3 is a gap of 1.0', () => {
    const others = roundHalfUp(13, 4, 1);
    expect(others).toBe('3.3');
    expect(gapOf('4.3', others, 1, gap)?.text).toBe('1.0');
  });

  it('at 0 places a gap of one whole step meets 1.0; at 2 places the size is told to 2 places', () => {
    expect(gapOf('5', '4', 0, gap)?.text).toBe('1');
    expect(gapOf('4', '4', 0, gap)).toBeNull();
    expect(gapOf('4.25', '3.24', 2, gap)?.text).toBe('1.01');
    expect(gapOf('4.24', '3.25', 2, gap)).toBeNull();
  });

  it('a threshold that is not a whole number of the last place shown is met only by a gap at least as wide (0 places, 1.5)', () => {
    const wide = { ...gap, threshold: 1.5 };
    expect(gapOf('5', '4', 0, wide)).toBeNull();
    expect(gapOf('5', '3', 0, wide)?.text).toBe('2');
  });
});
