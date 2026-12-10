import type { DefinitionProblem } from '@orbit360/contract';
import type * as z from 'zod';

/**
 * A fault the schema found, as a problem in plain words at its path. The
 * words follow version 1's (report-template/definition/schema.ts), so an
 * administrator reads one voice whichever version a definition is.
 */

type Issue = z.core.$ZodIssue;

const CUSTOM: Readonly<Record<string, string>> = {
  'not a slug':
    'must be lower-case letters, digits and single hyphens, starting with a letter',
  'not one line':
    'must be one line, with no line break, no space at either end and no character that changes the direction it reads in',
  'not as written':
    'must not hold a character that changes the direction it reads in',
  'not a colour': 'must be a colour as six hexadecimal digits, such as #1a2b3c',
  'not a field': 'must name only fields that exist inside its braces',
  'not a link':
    'must be an http, https or mailto address, with no name or password in it',
  'not an identifier': 'must be an identifier',
  'a group named twice': 'must not name a group twice',
  'not a step of the delay': 'must be in steps of 20',
  'past the last column': 'must not reach past the twelfth column',
};

const KINDS: Readonly<Record<string, string>> = {
  int: 'a whole number',
  number: 'a number',
  string: 'text',
  boolean: 'true or false',
  array: 'a list',
  object: 'an object',
  record: 'an object',
};

function fieldNameOf(path: readonly string[]): string {
  const named = [...path].reverse().find((segment) => !/^\d+$/.test(segment));
  return named === undefined ? 'The design' : `"${named}"`;
}

function oneOf(values: readonly unknown[]): string {
  const shown = values.map(String);
  const last = shown[shown.length - 1] ?? '';
  return shown.length <= 1
    ? last
    : `one of ${shown.slice(0, -1).join(', ')} or ${last}`;
}

function sizeInWords(
  bound: string,
  origin: string,
  limit: number | bigint,
): string {
  const n = Number(limit);
  switch (origin) {
    case 'string':
      return `have ${bound} ${n} character${n === 1 ? '' : 's'}`;
    case 'array':
    case 'set':
      return `have ${bound} ${n} item${n === 1 ? '' : 's'}`;
    default:
      return `be ${bound} ${n}`;
  }
}

function messageOf(issue: Issue, path: readonly string[]): string {
  const field = fieldNameOf(path);
  switch (issue.code) {
    case 'invalid_type':
      return `${field} must be ${KINDS[issue.expected] ?? `of the kind ${issue.expected}`}.`;
    case 'invalid_value':
      return `${field} must be ${oneOf(issue.values)}.`;
    case 'too_small':
      return `${field} must ${sizeInWords('at least', issue.origin, issue.minimum)}.`;
    case 'too_big':
      return `${field} must ${sizeInWords('at most', issue.origin, issue.maximum)}.`;
    case 'invalid_union':
      return `${field} must say which kind it is, and be one this design may hold.`;
    case 'invalid_format':
    case 'custom':
      return `${field} ${CUSTOM[issue.message] ?? 'is not a valid value'}.`;
    default:
      return `${field} is not a valid value.`;
  }
}

/** One issue of the schema as problems: an unknown field each by its name, anything else as one sentence. */
export function problemsOfIssue(issue: Issue): readonly DefinitionProblem[] {
  const path = issue.path.map(String);
  if (issue.code === 'unrecognized_keys') {
    return issue.keys.map((key) => ({
      path: [...path, key].join('.'),
      message: `"${key}" is not a field of a report design.`,
    }));
  }
  return [{ path: path.join('.'), message: messageOf(issue, path) }];
}
