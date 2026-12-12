/**
 * Identifiers of the sample data. They are fixed, so that an address copied
 * from one visit opens the same record on the next: each is a well-formed
 * identifier whose first block names the kind of record and whose last block
 * counts from 1.
 */
const KINDS = {
  user: '0a000001',
  orgUnit: '0a000002',
  orgLevel: '0a000009',
  survey: '0a000003',
  surveyVersion: '0a000004',
  section: '0a000005',
  question: '0a000006',
  cycle: '0a000007',
  assignment: '0a000008',
} as const;

export type SampleKind = keyof typeof KINDS;

export function sampleId<T extends string>(kind: SampleKind, n: number): T {
  return `${KINDS[kind]}-0000-4000-8000-${String(n).padStart(12, '0')}` as T;
}
