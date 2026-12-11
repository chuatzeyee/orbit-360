// A resolved theme as what the style sheets read: the name of the field a page stands
// on, and custom properties. Under the product's own palette nothing is written and
// the stage's tokens stand, in both colour schemes and every look. Every colour written
// is one the engine made and checked; nothing is mixed here.
import type {
  FieldColourScheme,
  FieldColours,
  PageFieldRole,
  ResolvedField,
  ResolvedTheme,
} from '@orbit360/contract';

export type FieldName = 'paper' | 'white' | 'lavender' | 'ink' | 'royal';

const FIELD_NAME: Readonly<Record<PageFieldRole, FieldName>> = {
  PAPER: 'paper',
  RAISED: 'white',
  TINT: 'lavender',
  DEEP: 'ink',
  ACCENT: 'royal',
};

/** The stage's name for what a page stands on; a page with a pair of its own is named as paper and carries its colours. */
export const fieldNameOf = (field: ResolvedField): FieldName =>
  field.role === 'CUSTOM' ? 'paper' : FIELD_NAME[field.role];

export type StyleVars = Readonly<Record<string, string>>;

/** The property each colour of a surface is read as. The forward control and the focus ring take the ink. */
const COLOUR_VARS: Readonly<Record<string, keyof FieldColours>> = {
  '--nv-field': 'background',
  '--nv-fg': 'ink',
  '--nv-fg-2': 'inkQuiet',
  '--nv-fg-3': 'inkFaint',
  '--nv-line': 'line',
  '--nv-line-2': 'lineStrong',
  '--nv-panel': 'panel',
  '--nv-hover': 'hover',
  '--nv-hi': 'markOthers',
  '--nv-self': 'markSelf',
  '--nv-go': 'ink',
  '--nv-go-ink': 'background',
  '--nv-go-h': 'inkQuiet',
  '--nv-ring': 'ink',
};

function schemeVars(scheme: FieldColourScheme, lightOnly: boolean): StyleVars {
  const { light, dark } = scheme;
  return Object.fromEntries(
    Object.entries(COLOUR_VARS).map(([name, colour]) => [
      name,
      dark === null || lightOnly
        ? light[colour]
        : `light-dark(${light[colour]}, ${dark[colour]})`,
    ]),
  );
}

/**
 * The colours of the field a page stands on, as properties; `null` where the product's
 * tokens stand. Paper takes the light half alone.
 */
export function fieldVars(
  theme: ResolvedTheme,
  field: ResolvedField,
  lightOnly = false,
): StyleVars | null {
  const scheme =
    field.colours ??
    (field.role === 'CUSTOM' ? null : (theme.surfaces?.[field.role] ?? null));
  return scheme === null ? null : schemeVars(scheme, lightOnly);
}

// FRAUNCES is the stored name of the product's serif, whatever that is drawn in: the
// stack is the product's own token, Canela where a build is given it and Fraunces where
// it is not, so a design never names a second serif beside the product's.
const FACE = {
  FRAUNCES: 'var(--font-serif)',
  GOOGLE_SANS:
    "'Google Sans Variable', 'Google Sans', 'Segoe UI', system-ui, -apple-system, sans-serif",
  IBM_PLEX_SANS: "'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif",
} as const;

/**
 * What a theme sets on whatever holds its pages: the faces, the scale of the type, the
 * corners and the weight of a line. The product's own pair of faces is not written, so
 * the look and paper go on choosing their cuts of them.
 */
export function themeVars(theme: ResolvedTheme): StyleVars {
  const own = theme.display !== 'FRAUNCES' || theme.body !== 'GOOGLE_SANS';
  return {
    ...(own
      ? {
          '--font-display': FACE[theme.display],
          '--font-body': FACE[theme.body],
        }
      : {}),
    '--nv-scale': String(theme.scale),
    '--nv-radius': `${theme.cornerPx}px`,
    '--nv-radius-card': `${Math.round(theme.cornerPx * 1.67)}px`,
    '--nv-rule': `${theme.linePx}px`,
  };
}
