import { BLOCK_ENTRANCES, type DesignBlock } from '@orbit360/contract';
import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { at } from '../defaults/make';
import { STARTING_DESIGNS_BY_NAME } from '../defaults/starting-designs';
import {
  ENTRANCES_FOR,
  dwellProblems,
  entranceEndOf,
  entranceProblems,
} from './motion-rules';

const heading = (motion: Partial<DesignBlock['motion']>): DesignBlock => {
  const base = at('one', 1, 12);
  return {
    ...base,
    motion: { ...base.motion, ...motion },
    kind: 'HEADING',
    text: 'A title',
    level: 'TITLE',
    size: 'L',
  };
};

describe('the entrance of a block', () => {
  it('is one of the stage’s own kinds, for every kind of block', () => {
    for (const entrances of Object.values(ENTRANCES_FOR)) {
      expect(entrances.length).toBeGreaterThan(0);
      entrances.forEach((each) => expect(BLOCK_ENTRANCES).toContain(each));
    }
  });

  it('can always be none, so reduced motion and print lose nothing', () => {
    for (const entrances of Object.values(ENTRANCES_FOR)) {
      expect(entrances).toContain('NONE');
    }
  });

  it('is refused where the kind has nothing of it to move', () => {
    expect(entranceProblems(heading({ entrance: 'WORDS' }), 'p')).toEqual([]);
    expect(
      entranceProblems(heading({ entrance: 'COUNT_UP' }), 'p').map(
        ({ path }) => path,
      ),
    ).toEqual(['p.motion.entrance']);
  });

  it('ends after its place in the stagger, its delay and its own time, at the design’s pace', () => {
    expect(entranceEndOf(heading({ entrance: 'NONE', order: 9 }), 1)).toBe(0);
    expect(entranceEndOf(heading({ order: 0 }), 1)).toBe(700);
    expect(entranceEndOf(heading({ order: 2, delayMs: 100 }), 1)).toBe(980);
    expect(
      entranceEndOf(heading({ order: 2, delayMs: 100, durationMs: 400 }), 1.25),
    ).toBe(850);
  });
});

describe('the time a page stays', () => {
  it.each(Object.entries(STARTING_DESIGNS_BY_NAME))(
    'is long enough for every entrance of the %s design',
    (_name, design) => {
      expect(dwellProblems(design)).toEqual([]);
    },
  );

  it('must leave a second after the last entrance ends', () => {
    const [first] = BLANK_REPORT_DESIGN.pages;
    const late = heading({ order: 20, delayMs: 2000, durationMs: 2400 });
    const design = {
      ...BLANK_REPORT_DESIGN,
      pages: [{ ...first, blocks: [late] }],
    };
    expect(dwellProblems(design).map(({ path }) => path)).toEqual([
      'pages.0.blocks.0.motion',
    ]);
    expect(
      dwellProblems({
        ...design,
        pages: [{ ...first, blocks: [late], dwellMs: 20000 }],
      }),
    ).toEqual([]);
    // A page Play does not go on from has no time to run out.
    expect(
      dwellProblems({
        ...design,
        pages: [{ ...first, blocks: [late], auto: false }],
      }),
    ).toEqual([]);
  });
});
