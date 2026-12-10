import { sha256Hex } from '../../../crypto/sha256';
import type { ReportTemplateDefinition } from '@orbit360/contract';

/**
 * The canonical form of a report template definition: the one serialisation
 * its checksum is taken over.
 *
 * THIS IS THE DEFINITION OF EVERY STORED CHECKSUM, the standard template's
 * included. A change to what it writes makes every published
 * version's checksum wrong at once; canonical.spec.ts holds fixed values to
 * written-out digests for that reason.
 *
 * Unlike the survey form, which names every key, this one is generic: the
 * definition has sixteen kinds of block and is only ever written after the
 * schema has refused unknown keys, so sorting the keys gives a
 * stable form without a second list of them to keep in step. Object keys are
 * written in code-point order at every depth; lists keep their order; text is
 * written as given, with no change of case, no Unicode normalisation and no
 * escaping beyond what JSON requires; numbers as JSON writes them; no white
 * space. Anything JSON cannot carry faithfully is refused, never dropped.
 */
export function canonicalJsonOf(value: unknown): string {
  return JSON.stringify(canonicalValue(value, '$'));
}

/** The canonical form of a definition. */
export function canonicalOf(definition: ReportTemplateDefinition): string {
  return canonicalJsonOf(definition);
}

/** SHA-256 of the canonical form as UTF-8, in 64 lower-case hexadecimal characters. */
export function checksumOf(definition: ReportTemplateDefinition): string {
  return checksumOfJson(definition);
}

/** The checksum of any JSON value, such as a stored definition read back and parsed. */
export function checksumOfJson(value: unknown): string {
  return sha256Hex(canonicalJsonOf(value));
}

type Canonical =
  | null
  | boolean
  | number
  | string
  | readonly Canonical[]
  | { readonly [key: string]: Canonical };

function canonicalValue(value: unknown, path: string): Canonical {
  if (
    value === null ||
    typeof value === 'boolean' ||
    typeof value === 'string'
  ) {
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError(
        `${path}: a number that is not finite has no canonical form`,
      );
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      canonicalValue(item, `${path}[${index}]`),
    );
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort(byCodePoint)
        .map((key) => [key, canonicalValue(value[key], `${path}.${key}`)]),
    );
  }
  throw new TypeError(`${path}: a ${describe(value)} has no canonical form`);
}

function isPlainObject(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Code-point order, the same in every locale (`sort()`'s default is UTF-16 code units, which differ above U+FFFF). */
function byCodePoint(a: string, b: string): number {
  const left = Array.from(a, (c) => c.codePointAt(0) ?? 0);
  const right = Array.from(b, (c) => c.codePointAt(0) ?? 0);
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] - right[index];
    }
  }
  return left.length - right.length;
}

function describe(value: unknown): string {
  if (value === undefined) return 'missing value (undefined)';
  if (value instanceof Date) return 'date';
  return typeof value === 'object' ? 'non-plain object' : typeof value;
}
