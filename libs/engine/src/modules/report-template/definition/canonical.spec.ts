import { createHash } from 'node:crypto';
import {
  canonicalJsonOf,
  canonicalOf,
  checksumOf,
  checksumOfJson,
} from './canonical';
import type { ReportTemplateDefinition } from '@orbit360/contract';

const sha256 = (text: string): string =>
  createHash('sha256').update(text, 'utf8').digest('hex');

describe('the canonical form of a report template definition', () => {
  it('writes every object’s keys in code-point order, at every depth, with no white space', () => {
    expect(canonicalJsonOf({ b: 1, a: { d: [true, null], c: 'x' } })).toBe(
      '{"a":{"c":"x","d":[true,null]},"b":1}',
    );
  });

  it('does not depend on the order of the keys it is given', () => {
    expect(canonicalJsonOf({ z: 1, y: { q: 2, p: 3 } })).toBe(
      canonicalJsonOf({ y: { p: 3, q: 2 }, z: 1 }),
    );
  });

  it('keeps the order of lists, which is meaningful (blocks are drawn in order)', () => {
    expect(canonicalJsonOf([2, 1])).not.toBe(canonicalJsonOf([1, 2]));
  });

  it('orders keys by code point, not by locale, so "Z" comes before "a"', () => {
    expect(canonicalJsonOf({ a: 1, Z: 2 })).toBe('{"Z":2,"a":1}');
  });

  it('writes text as given: no change of case, no Unicode normalisation, no escaping beyond JSON’s', () => {
    expect(canonicalJsonOf({ t: '领导力 தலைமை' })).toBe('{"t":"领导力 தலைமை"}');
    expect(canonicalJsonOf('é')).not.toBe(canonicalJsonOf('é'));
  });

  it('writes numbers as JSON does, so 1.0 and 1 are one form', () => {
    expect(canonicalJsonOf({ threshold: 1.0 })).toBe('{"threshold":1}');
  });

  it.each([
    ['undefined', { a: undefined }],
    ['a function', { a: () => 1 }],
    ['a bigint', { a: BigInt(1) }],
    ['infinity', { a: Number.POSITIVE_INFINITY }],
    ['not a number', { a: Number.NaN }],
    ['a date', { a: new Date(0) }],
    ['a symbol', { a: Symbol('s') }],
  ])('refuses %s, which JSON cannot carry faithfully', (_name, value) => {
    expect(() => canonicalJsonOf(value)).toThrow(TypeError);
  });

  it('the checksum is SHA-256 of the canonical form as UTF-8, in 64 lower-case hexadecimal characters', () => {
    const definition = {
      schemaVersion: 1,
    } as unknown as ReportTemplateDefinition;
    expect(canonicalOf(definition)).toBe('{"schemaVersion":1}');
    expect(checksumOf(definition)).toBe(sha256('{"schemaVersion":1}'));
    expect(checksumOf(definition)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('one fixed value gives one written-out digest, so a change to the form fails here', () => {
    expect(checksumOfJson({ b: [1, 'two'], a: null })).toBe(
      '7405a42ac18ef43c1df67bf06ad61c91741ce7be701bde16c8a00e699d3e4219',
    );
  });

  it('a stored definition read back from JSON text gives the checksum of the definition written', () => {
    const value = {
      scoring: { othersGroups: ['MANAGER', 'PEER'] },
      schemaVersion: 1,
    };
    expect(checksumOfJson(JSON.parse(JSON.stringify(value)) as unknown)).toBe(
      checksumOfJson(value),
    );
  });
});
