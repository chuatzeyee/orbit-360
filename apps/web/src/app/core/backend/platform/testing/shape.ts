/**
 * Compares two answers by their structure, values aside: the names of the
 * fields at every depth. It is how an answer of the platform is held to the
 * answer the demonstration gives for the same route, which every page is
 * already written against.
 *
 * - A field one has and the other has not is a difference.
 * - Two lists are compared by the union of their items' fields, so an empty
 *   list, or one whose items vary, is compared as far as it can be.
 * - `null` on either side says nothing about what could stand there.
 * - A field named in `open` holds a map by identifier or free content
 *   (a rich text document, a design): its own keys are not compared.
 */
export function shapeDifferences(
  expected: unknown,
  actual: unknown,
  open: readonly string[] = [],
  path = '',
): string[] {
  if (expected === null || actual === null || expected === undefined || actual === undefined) {
    return expected === undefined && actual !== undefined
      ? [`${path}: not in the demonstration's answer`]
      : actual === undefined && expected !== undefined
        ? [`${path}: missing`]
        : [];
  }
  if (Array.isArray(expected) || Array.isArray(actual)) {
    if (!Array.isArray(expected) || !Array.isArray(actual)) {
      return [`${path}: a list on one side only`];
    }
    if (expected.length === 0 || actual.length === 0) {
      return [];
    }
    return shapeDifferences(merged(expected), merged(actual), open, `${path}[]`);
  }
  if (typeof expected !== 'object' || typeof actual !== 'object') {
    return typeof expected === typeof actual
      ? []
      : [`${path}: ${typeof expected} expected, ${typeof actual} given`];
  }
  const left = expected as Record<string, unknown>;
  const right = actual as Record<string, unknown>;
  const differences: string[] = [];
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const at = path === '' ? key : `${path}.${key}`;
    if (!(key in right)) {
      differences.push(`${at}: missing`);
    } else if (!(key in left)) {
      differences.push(`${at}: not in the demonstration's answer`);
    } else if (!open.includes(key)) {
      differences.push(...shapeDifferences(left[key], right[key], open, at));
    }
  }
  return differences;
}

/** One value that has every field any item of the list has: the first that is not null, for each. */
function merged(items: readonly unknown[]): unknown {
  const objects = items.filter(
    (item): item is Record<string, unknown> =>
      typeof item === 'object' && item !== null && !Array.isArray(item),
  );
  if (objects.length !== items.length) {
    return items.find((item) => item !== null) ?? null;
  }
  const whole: Record<string, unknown> = {};
  for (const item of objects) {
    for (const [key, value] of Object.entries(item)) {
      const held = whole[key];
      if (held === undefined || held === null) {
        whole[key] = value;
      } else if (Array.isArray(held) && Array.isArray(value)) {
        whole[key] = [...held, ...value];
      }
    }
  }
  return whole;
}
