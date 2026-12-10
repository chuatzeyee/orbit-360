import { PALETTE_PRESETS, type PaletteSet } from '@orbit360/contract';
import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import {
  PALETTE_PRESET_COLOURS,
  PALETTE_PRESET_NAMES,
  paletteOf,
} from '../defaults/theme-presets';
import {
  contrastOf,
  contrastProblems,
  contrastWords,
  luminanceOf,
  mixOf,
  paletteProblems,
} from './contrast';

describe('contrast between two colours', () => {
  it('is 21 to 1 between black and white, and 1 to 1 for a colour on itself', () => {
    expect(contrastOf('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastOf('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastOf('#3b7bf5', '#3b7bf5')).toBe(1);
  });

  it('follows the relative luminance of each colour', () => {
    expect(luminanceOf('#000000')).toBe(0);
    expect(luminanceOf('#ffffff')).toBeCloseTo(1, 5);
    // The grey that is exactly 4.5 to 1 on white is near #767676.
    expect(contrastOf('#767676', '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrastOf('#777777', '#ffffff')).toBeLessThan(4.5);
  });

  it('says a ratio rounded down, so a pair that fails is never said to pass', () => {
    expect(contrastWords(4.49)).toBe('4.4 to 1');
    expect(contrastWords(21)).toBe('21.0 to 1');
  });

  it('mixes one colour towards another, channel by channel', () => {
    expect(mixOf('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mixOf('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mixOf('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});

describe('the pairs of a palette', () => {
  const good = PALETTE_PRESET_COLOURS.INK.light;

  it('pass in every preset, light and dark', () => {
    for (const preset of PALETTE_PRESETS) {
      if (preset === 'ORBIT') continue;
      const { light, dark } = PALETTE_PRESET_COLOURS[preset];
      expect(paletteProblems(light, `${preset}.light`)).toEqual([]);
      expect(dark).not.toBeNull();
      expect(paletteProblems(dark as PaletteSet, `${preset}.dark`)).toEqual([]);
    }
  });

  it('are named for the builder, every preset', () => {
    expect(Object.keys(PALETTE_PRESET_NAMES)).toEqual([...PALETTE_PRESETS]);
  });

  it('write no colour for the product’s own look', () => {
    expect(paletteOf(BLANK_REPORT_DESIGN.theme)).toBeNull();
    expect(
      paletteOf({
        ...BLANK_REPORT_DESIGN.theme,
        palette: { preset: 'EMBER', custom: null },
      }),
    ).toBe(PALETTE_PRESET_COLOURS.EMBER);
  });

  it('fail where text cannot be read on a surface, at the colour and with the ratio', () => {
    const found = paletteProblems(
      { ...good, text: '#999999' },
      'theme.palette.custom.light',
    );
    expect(found.map(({ path }) => path)).toEqual([
      'theme.palette.custom.light.text',
      'theme.palette.custom.light.text',
      'theme.palette.custom.light.text',
    ]);
    expect(found[0].message).toMatch(/needs at least 4\.5 to 1/);
  });

  it('ask less of a mark than of text', () => {
    // 3.5 to 1 on white: enough for a mark, not for text.
    const mid = '#8a8a8a';
    expect(contrastOf(mid, '#ffffff')).toBeGreaterThan(3);
    expect(contrastOf(mid, '#ffffff')).toBeLessThan(4.5);
    const set: PaletteSet = {
      ...good,
      paper: '#ffffff',
      raised: '#ffffff',
      tint: '#ffffff',
      markOthers: mid,
    };
    expect(
      paletteProblems(set, 'p').filter(({ path }) => path === 'p.markOthers'),
    ).toEqual([]);
  });
});

describe('the colour pairs of a design', () => {
  const { theme, pages } = BLANK_REPORT_DESIGN;

  it('finds nothing in a design of the product’s own look', () => {
    expect(contrastProblems(theme, pages)).toEqual([]);
  });

  it('checks both halves of a palette of the design’s own', () => {
    const bad = { ...PALETTE_PRESET_COLOURS.INK.light, onDeep: '#000000' };
    const found = contrastProblems(
      {
        ...theme,
        palette: { preset: 'INK', custom: { light: bad, dark: bad } },
      },
      pages,
    );
    expect(found.map(({ path }) => path)).toEqual([
      'theme.palette.custom.light.onDeep',
      'theme.palette.custom.dark.onDeep',
    ]);
  });

  it('asks 7 to 1 of a page’s own pair, and of the pair a repeat turns to', () => {
    const [first] = pages;
    const weak = {
      kind: 'CUSTOM',
      background: '#ffffff',
      ink: '#767676',
    } as const;
    expect(
      contrastProblems(theme, [
        {
          ...first,
          field: weak,
          repeat: {
            over: 'SECTION',
            whenNone: 'SKIP',
            alternate: { field: weak, transition: 'RISE' },
          },
        },
      ]).map(({ path }) => path),
    ).toEqual(['pages.0.field.ink', 'pages.0.repeat.alternate.field.ink']);
    expect(
      contrastProblems(theme, [
        {
          ...first,
          field: { kind: 'CUSTOM', background: '#ffffff', ink: '#111111' },
        },
      ]),
    ).toEqual([]);
  });
});
