/** One thing that can be chosen from a list: its value on the wire and its words. */
export interface Choice {
  readonly value: string;
  readonly words: string;
}

/** Each choice with whether it is chosen; a `null` list chooses every one. */
export function choicesOf(
  values: readonly string[] | null,
  all: readonly Choice[],
): readonly (Choice & { readonly on: boolean })[] {
  return all.map((choice) => ({
    ...choice,
    on: values === null || values.includes(choice.value),
  }));
}

/** The list with a value added or taken out, in the order it already had. */
export function toggled(
  list: readonly string[],
  value: string,
  on: boolean,
): readonly string[] {
  if (on) return list.includes(value) ? list : [...list, value];
  return list.filter((v) => v !== value);
}

/** A key not yet used among those given: `prefix-1`, `prefix-2`, and so on. */
export function freshKey(prefix: string, used: readonly string[]): string {
  let n = used.length + 1;
  while (used.includes(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}
