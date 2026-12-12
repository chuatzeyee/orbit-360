import type { AssignmentRow, CycleRateeRow } from '../assignment.mapper';
import type { CycleDetailRow, CycleSummaryRow } from '../cycle.mapper';
import type { NameUnitRow, PersonRefRow } from '../person-ref';

/**
 * TEST SUPPORT ONLY. Stored rows as this feature's selections read them, for
 * the specs of the mappers, the services and the routes. Each identifier is
 * well formed, as the contract's guard requires.
 */

/** A well-formed identifier that reads as its number: `id(7)` ends in `...0007`. */
export const id = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const CYCLE_ID = id(1000);
export const OTHER_CYCLE_ID = id(1001);
export const VERSION_ID = id(2000);

/** The invented people of the design, with an HR administrator. */
export const PERSON_IDS = {
  farah: id(1),
  aisha: id(2),
  ben: id(3),
  chet: id(4),
  devi: id(5),
  ethan: id(6),
  gita: id(7),
  harlan: id(8),
  imran: id(9),
  jodie: id(10),
  kumar: id(11),
  hana: id(20),
} as const;

export type RowPerson = keyof typeof PERSON_IDS;

/** The entry written beside every invented person's name unless a test says otherwise. */
export const NAME_UNIT_ID = id(3000);
/** The level of that entry. */
export const NAME_LEVEL_ID = id(3100);

export function nameUnitRow(over: Partial<NameUnitRow> = {}): NameUnitRow {
  return {
    id: NAME_UNIT_ID,
    name: 'Delivery',
    code: 'DELIVERY',
    isActive: true,
    levelId: NAME_LEVEL_ID,
    ...over,
  };
}

const DISPLAY_NAMES: Readonly<Record<RowPerson, string>> = {
  farah: 'Farah Irwin',
  aisha: 'Aisha Redfern',
  ben: 'Ben Thorne',
  chet: 'Chet Wilder',
  devi: 'Devi Norwood',
  ethan: 'Ethan Lund',
  gita: 'Gita Ross',
  harlan: 'Harlan Zeller',
  imran: 'Imran Yardley',
  jodie: 'Jodie Orme',
  kumar: 'Kumar Penhale',
  hana: 'Hana Lund',
};

export function personRow(
  name: RowPerson,
  over: Partial<PersonRefRow> = {},
): PersonRefRow {
  return {
    id: PERSON_IDS[name],
    displayName: DISPLAY_NAMES[name],
    username: name.toLowerCase(),
    unit: nameUnitRow(),
    isActive: true,
    ...over,
  };
}

export function cycleSummaryRow(
  over: Partial<CycleSummaryRow> = {},
): CycleSummaryRow {
  return {
    id: CYCLE_ID,
    name: '2026 year-end review',
    status: 'DRAFT',
    startDate: new Date('2026-12-01T00:00:00.000Z'),
    endDate: new Date('2026-12-18T00:00:00.000Z'),
    resultsStatus: null,
    resultsComputedAt: null,
    resultsReleased: false,
    createdAt: new Date('2026-11-26T02:30:00.000Z'),
    surveyVersion: {
      id: VERSION_ID,
      title: 'Team 360',
      versionNumber: 2,
    },
    ...over,
  };
}

export function cycleDetailRow(
  over: Partial<CycleDetailRow> = {},
): CycleDetailRow {
  return {
    ...cycleSummaryRow(),
    description: 'The annual 360 review.',
    activatedAt: null,
    closedAt: null,
    archivedAt: null,
    resultsReleaseChangedAt: null,
    raterGroups: [
      { groupType: 'SELF', isAnonymous: false, minResponses: null },
      { groupType: 'MANAGER', isAnonymous: false, minResponses: null },
      { groupType: 'PEER', isAnonymous: true, minResponses: 3 },
      { groupType: 'DIRECT_REPORT', isAnonymous: true, minResponses: 3 },
    ],
    createdBy: personRow('hana'),
    activatedBy: null,
    closedBy: null,
    archivedBy: null,
    resultsReleaseChangedBy: null,
    ...over,
  };
}

export function assignmentRow(
  rater: RowPerson,
  raterGroupType: string,
  ratee: RowPerson,
  over: Partial<AssignmentRow> = {},
): AssignmentRow {
  return {
    id: id(
      5000 +
        Object.keys(PERSON_IDS).indexOf(rater) * 100 +
        Object.keys(PERSON_IDS).indexOf(ratee),
    ),
    raterGroupType,
    status: 'PENDING',
    reviewSessionId: null,
    rater: personRow(rater),
    ratee: personRow(ratee),
    ...over,
  };
}

export function rateeRow(
  name: RowPerson,
  manager: RowPerson | null = null,
): CycleRateeRow {
  return {
    user: {
      ...personRow(name),
      manager: manager === null ? null : personRow(manager),
    },
  };
}
