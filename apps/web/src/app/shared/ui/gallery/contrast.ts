// Contrast for the gallery's swatches (WCAG 2.2 relative luminance). Colours are read
// back from the browser, which gives them as rgb() or rgba(); a translucent colour is
// laid over the colour beneath it first.

type Rgba = readonly [number, number, number, number];

export function parseColour(text: string): Rgba | null {
  const match = /rgba?\(([^)]+)\)/.exec(text);
  if (!match) return null;
  const parts = match[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length < 3 || parts.some(Number.isNaN)) return null;
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
}

export function over(top: Rgba, under: Rgba): Rgba {
  const a = top[3];
  return [0, 1, 2]
    .map((i) => top[i] * a + under[i] * (1 - a))
    .concat(1) as unknown as Rgba;
}

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The first solid background at or above an element. */
function groundOf(element: Element | null): Rgba {
  for (let at = element; at; at = at.parentElement) {
    const colour = parseColour(getComputedStyle(at).backgroundColor);
    if (colour && colour[3] > 0.99) return colour;
  }
  return [255, 255, 255, 1];
}

/** The contrast of an element's text on its own background, over what lies beneath it. */
export function contrastOf(element: Element): string {
  const style = getComputedStyle(element);
  const base = groundOf(element.parentElement);
  const ground = parseColour(style.backgroundColor);
  const ink = parseColour(style.color);
  if (!ink) return '';
  const back = ground ? over(ground, base) : base;
  return `${contrast(over(ink, back), back).toFixed(1)}:1`;
}
