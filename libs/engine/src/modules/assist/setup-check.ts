import type { RaterGroupType } from '@orbit360/contract';
import { cannotReachMinimum } from '../cycle/small-groups';

/**
 * A check of a cycle's setup before it starts, over what the
 * administrator's page already holds. Advice: what stops a cycle starting
 * is the server's own readiness.
 */

export const SETUP_LIMITS = {
  /** Above this many reviews one reviewer is called heavily loaded. */
  heavyLoad: 8,
  /** Above this many the reviewer is listed first. */
  veryHeavyLoad: 12,
  /** Fewer days than this from start to end is a short window. */
  shortWindowDays: 5,
} as const;

export const SETUP_CODES = [
  'CANNOT_REACH',
  'AT_MINIMUM',
  'HEAVY_LOAD',
  'MANAGER_AS_PEER',
  'NO_SELF',
  'NO_MANAGER',
  'NOT_SIGNED_IN',
  'SHORT_WINDOW',
  'OVERLAP',
] as const;
export type SetupCode = (typeof SETUP_CODES)[number];

export interface SetupFinding {
  readonly code: SetupCode;
  /** A label line: no full stop. */
  readonly label: string;
}

export interface SetupPerson {
  readonly id: string;
  readonly name: string;
}

export interface SetupAssignment {
  readonly reviewer: SetupPerson;
  readonly reviewee: SetupPerson;
  readonly group: RaterGroupType;
}

export interface SetupInput {
  /** The groups the cycle uses, with the minimum of each anonymous one. */
  readonly groups: readonly {
    readonly type: RaterGroupType;
    readonly isAnonymous: boolean;
    readonly minimum: number | null;
    readonly label: string;
  }[];
  readonly reviewees: readonly (SetupPerson & {
    readonly managerId: string | null;
  })[];
  readonly assignments: readonly SetupAssignment[];
  /** The reviewers who have never accepted their invitation, where that is known. */
  readonly notSignedIn: number;
  /** Whole days from the start date to the end date; `null` where a date is missing. */
  readonly days: number | null;
  /** People who are also reviewed in another running cycle, as the server says. */
  readonly overlaps: readonly { readonly name: string; readonly cycle: string }[];
}

const finding = (code: SetupCode, label: string): SetupFinding => ({
  code,
  label,
});

export function setupCheck(input: SetupInput): SetupFinding[] {
  const uses = (type: RaterGroupType): boolean =>
    input.groups.some((group) => group.type === type);
  const of = (reviewee: string, group: RaterGroupType): SetupAssignment[] =>
    input.assignments.filter(
      (each) => each.reviewee.id === reviewee && each.group === group,
    );

  const groups = input.reviewees.flatMap((reviewee) =>
    input.groups
      .filter((group) => group.isAnonymous && group.minimum !== null)
      .flatMap((group) => {
        const asked = of(reviewee.id, group.type).length;
        const minimum = group.minimum as number;
        if (cannotReachMinimum(asked, minimum)) {
          return [
            finding(
              'CANNOT_REACH',
              `${group.label} of ${reviewee.name}: ${asked} asked, minimum ${minimum}`,
            ),
          ];
        }
        return asked === minimum
          ? [
              finding(
                'AT_MINIMUM',
                `${group.label} of ${reviewee.name}: ${minimum} asked, all must answer`,
              ),
            ]
          : [];
      }),
  );

  const load = new Map<string, { name: string; count: number }>();
  for (const { reviewer } of input.assignments) {
    const held = load.get(reviewer.id) ?? { name: reviewer.name, count: 0 };
    load.set(reviewer.id, { ...held, count: held.count + 1 });
  }
  const heavy = [...load.values()]
    .filter(({ count }) => count > SETUP_LIMITS.heavyLoad)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map(({ name, count }) =>
      finding('HEAVY_LOAD', `${name} reviews ${count} people`),
    );
  const veryHeavy = [...load.values()].some(
    ({ count }) => count > SETUP_LIMITS.veryHeavyLoad,
  );

  const managerAsPeer = input.reviewees.flatMap((reviewee) =>
    of(reviewee.id, 'PEER')
      .filter(({ reviewer }) => reviewer.id === reviewee.managerId)
      .map(({ reviewer }) =>
        finding(
          'MANAGER_AS_PEER',
          `${reviewer.name} is a peer of ${reviewee.name}`,
        ),
      ),
  );
  const missing = (
    group: 'SELF' | 'MANAGER',
    code: 'NO_SELF' | 'NO_MANAGER',
    words: string,
  ): SetupFinding[] =>
    uses(group)
      ? input.reviewees
          .filter((reviewee) => of(reviewee.id, group).length === 0)
          .map((reviewee) => finding(code, `${reviewee.name} has no ${words}`))
      : [];

  const rest = [
    ...groups.filter(({ code }) => code === 'CANNOT_REACH'),
    ...groups.filter(({ code }) => code === 'AT_MINIMUM'),
    ...(veryHeavy ? [] : heavy),
    ...managerAsPeer,
    ...missing('SELF', 'NO_SELF', 'self review'),
    ...missing('MANAGER', 'NO_MANAGER', 'manager review'),
    ...(input.notSignedIn > 0
      ? [
          finding(
            'NOT_SIGNED_IN',
            input.notSignedIn === 1
              ? '1 reviewer has not signed in'
              : `${input.notSignedIn} reviewers have not signed in`,
          ),
        ]
      : []),
    ...(input.days !== null && input.days < SETUP_LIMITS.shortWindowDays
      ? [
          finding(
            'SHORT_WINDOW',
            `Open for ${input.days} ${input.days === 1 ? 'day' : 'days'}`,
          ),
        ]
      : []),
    ...input.overlaps.map(({ name, cycle }) =>
      finding('OVERLAP', `${name} is also in ${cycle}`),
    ),
  ];
  // A reviewer above the higher threshold is listed before everything else.
  return veryHeavy ? [...heavy, ...rest] : rest;
}
