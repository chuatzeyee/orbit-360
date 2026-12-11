import type { FieldColours, ResolvedTheme } from '@orbit360/contract';
import { fieldNameOf, fieldVars, themeVars } from './theme-vars';

const colours = (seed: string): FieldColours => ({
  background: `#${seed}0000`,
  ink: `#${seed}1111`,
  inkQuiet: `#${seed}2222`,
  inkFaint: `#${seed}3333`,
  line: `#${seed}4444`,
  lineStrong: `#${seed}5555`,
  panel: `#${seed}6666`,
  hover: `#${seed}7777`,
  markOthers: `#${seed}8888`,
  markSelf: `#${seed}9999`,
});

const ORBIT: ResolvedTheme = {
  preset: 'ORBIT',
  surfaces: null,
  display: 'FRAUNCES',
  body: 'GOOGLE_SANS',
  scale: 1,
  cornerPx: 6,
  linePx: 1,
  pace: 1,
};

describe('a theme as custom properties', () => {
  it('names the five surfaces as the stage names its fields', () => {
    expect(
      (['PAPER', 'RAISED', 'TINT', 'DEEP', 'ACCENT'] as const).map((role) =>
        fieldNameOf({ role, colours: null }),
      ),
    ).toEqual(['paper', 'white', 'lavender', 'ink', 'royal']);
  });

  it("writes no colour and no face under the product's own palette and faces", () => {
    expect(fieldVars(ORBIT, { role: 'DEEP', colours: null })).toBeNull();
    expect(Object.keys(themeVars(ORBIT))).toEqual([
      '--nv-scale',
      '--nv-radius',
      '--nv-radius-card',
      '--nv-rule',
    ]);
  });

  it('writes both halves of a palette, and the light half alone on paper', () => {
    const surface = { light: colours('aa'), dark: colours('bb') };
    const theme: ResolvedTheme = {
      ...ORBIT,
      preset: 'INK',
      surfaces: {
        PAPER: surface,
        RAISED: surface,
        TINT: surface,
        DEEP: surface,
        ACCENT: surface,
      },
    };
    const field = { role: 'TINT', colours: null } as const;
    expect(fieldVars(theme, field)?.['--nv-fg']).toBe(
      'light-dark(#aa1111, #bb1111)',
    );
    expect(fieldVars(theme, field)?.['--nv-hi']).toBe(
      'light-dark(#aa8888, #bb8888)',
    );
    expect(fieldVars(theme, field, true)?.['--nv-field']).toBe('#aa0000');
  });

  it("writes a page's own pair, which has no dark half", () => {
    const own = { light: colours('cc'), dark: null };
    expect(
      fieldVars(ORBIT, { role: 'CUSTOM', colours: own })?.['--nv-field'],
    ).toBe('#cc0000');
  });

  it('writes the faces a design chose, the scale, the corners and the line', () => {
    const vars = themeVars({
      ...ORBIT,
      display: 'IBM_PLEX_SANS',
      body: 'IBM_PLEX_SANS',
      scale: 1.12,
      cornerPx: 14,
      linePx: 2,
    });
    expect(vars['--font-display']).toContain('IBM Plex Sans');
    expect(vars['--nv-scale']).toBe('1.12');
    expect(vars['--nv-radius']).toBe('14px');
    expect(vars['--nv-rule']).toBe('2px');
  });

  it("sets a design's serif titles in the product's serif, never one of its own", () => {
    const vars = themeVars({ ...ORBIT, display: 'FRAUNCES', body: 'IBM_PLEX_SANS' });
    expect(vars['--font-display']).toBe('var(--font-serif)');
    expect(vars['--font-body']).toContain('IBM Plex Sans');
  });
});
