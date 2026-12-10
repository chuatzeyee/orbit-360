/**
 * A whole number typed into a number box. While a person types, a value out
 * of range is left as typed, since it may be the start of one in range ("1"
 * on the way to "12"); only when the box is left is it brought into range,
 * and the box shows the value kept.
 */

export interface NumberRange {
  readonly min: number;
  readonly max: number;
}

/** The box's text as a whole number in range, or `null` while it is not one. */
export function typedInRange(text: string, range: NumberRange): number | null {
  const value = Number(text);
  return text.trim() !== '' &&
    Number.isInteger(value) &&
    value >= range.min &&
    value <= range.max
    ? value
    : null;
}

/** The box's text brought into range when it is left: rounded, then held to its ends; the lowest where it is no number. */
export function keptInRange(text: string, range: NumberRange): number {
  const value = Math.round(Number(text));
  return text.trim() === '' || !Number.isFinite(value)
    ? range.min
    : Math.min(range.max, Math.max(range.min, value));
}

/** The number box of an input or change event. */
export const boxOf = (event: Event): HTMLInputElement =>
  event.target as HTMLInputElement;
