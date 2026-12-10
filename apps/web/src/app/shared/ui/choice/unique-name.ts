let last = 0;

/**
 * A name no other caller has been given, for the `name` of a group of radio buttons or
 * the `id` that ties a label to its control. Each group needs a name of its own, so
 * that the arrow keys move only within it and a choice in one never changes another.
 */
export function uniqueName(prefix: string): string {
  last += 1;
  return `${prefix}-${last}`;
}
