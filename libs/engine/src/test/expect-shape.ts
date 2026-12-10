/**
 * The keys of a contract type, written out once in a test. The compiler
 * refuses a key the type does not have and notices one left out, so the list
 * cannot drift from the contract.
 *
 * `true` for a field that is looked at no further. For a field that holds an
 * object of a contract type of its own, or a list of them, give that type's
 * shape and it is held to its keys as well:
 *
 *   const PERSON_REF: Shape<PersonRef> = { id: true, displayName: true };
 *   const SUMMARY: Shape<CycleRateeSummary> = { ratee: PERSON_REF, addedAt: true };
 */
export type Shape<T> = {
  readonly [Key in keyof Required<T>]:
    | true
    | Shape<ElementOf<NonNullable<T[Key]>>>;
};

type ElementOf<Value> = Value extends readonly (infer Item)[] ? Item : Value;

type AnyShape = Readonly<Record<string, unknown>>;

/**
 * Fails unless `value` holds exactly the keys of its contract type: none
 * left out, none added, each set to a value or to `null`. It is how a test proves
 * that no stored record was passed through. A field that is `null` is not
 * looked into; every item of a list is.
 */
export function expectShape<T>(
  value: unknown,
  shape: Shape<T>,
  at = 'the response',
): asserts value is T {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${at} is not an object`);
  }
  const held = value as AnyShape;
  const named = Object.keys(shape);
  const extra = Object.keys(held).filter((key) => !named.includes(key));
  const missing = named.filter((key) => held[key] === undefined);
  if (extra.length > 0 || missing.length > 0) {
    throw new Error(
      `${at} does not hold exactly the keys of its contract type: ` +
        `not in the type [${extra.join(', ')}]; missing [${missing.join(', ')}]`,
    );
  }
  for (const key of named) {
    const inner = (shape as AnyShape)[key];
    const part = held[key];
    if (inner === true || part === null) {
      continue;
    }
    const items: readonly unknown[] = Array.isArray(part) ? part : [part];
    items.forEach((item, position) =>
      expectShape<unknown>(
        item,
        inner as Shape<unknown>,
        Array.isArray(part) ? `${at}.${key}.${position}` : `${at}.${key}`,
      ),
    );
  }
}
