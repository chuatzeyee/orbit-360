import {
  type DateOnly,
  type IsoDateTime,
  type OrgStructure,
} from '@orbit360/contract';
import { cycleDates, surveyCanonical } from '@orbit360/engine';
import * as sample from '@orbit360/engine/sample';
import { storeResults } from '../logic/results';
import { extendSeed as extendWithAnswering } from './answering-and-cycles';
import { extendSeed as extendWithPeople } from './people-and-surveys';
import {
  DEFAULT_REPORT_TEMPLATE_VERSION_ID,
  seedReportTemplates,
  seedReportTemplateVersions,
} from './report-templates';
import { extendSeed as extendWithTemplates } from './templates-and-exports';
import type {
  AssignmentRow,
  CycleRow,
  DemoState,
  OrgUnitRow,
  RaterGroupRow,
  ResponseRow,
  UserRow,
} from '../state';

/**
 * The state the demonstration begins with, built from the engine's sample
 * data and dated from the moment given: the closed cycle is always in the
 * recent past and the active one always under way. The closed cycle's results
 * are computed here by the engine's own rule, as closing a cycle computes them.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const { SAMPLE_PEOPLE, SAMPLE_ORG_UNITS, SAMPLE_ORG_LEVELS, SAMPLE_CYCLES } =
  sample;

/** The structure the invented organisation chose for itself: three levels, the top one written beside a name. */
export const SEED_STRUCTURE: OrgStructure = {
  levels: Object.values(SAMPLE_ORG_LEVELS),
  nameLevelId: SAMPLE_ORG_LEVELS.division.id,
  editCounter: 1,
};

/** The moment a whole number of days from `now`, at the same time of day. */
const momentAt = (now: Date, days: number): Date =>
  new Date(now.getTime() + days * DAY_MS);

const iso = (moment: Date): IsoDateTime => moment.toISOString() as IsoDateTime;

/** The calendar date in product time a whole number of days from `now`. */
const dateAt = (now: Date, days: number): DateOnly =>
  cycleDates.todayInProductTime(momentAt(now, days));

/** How long before the first visit the organisation was set up. */
const SET_UP_DAYS = -120;

function orgUnits(now: Date): OrgUnitRow[] {
  return Object.values(SAMPLE_ORG_UNITS).map((unit) => ({
    id: unit.id,
    levelId: SAMPLE_ORG_LEVELS[unit.level].id,
    name: unit.name,
    code: unit.code,
    parentId: unit.parent ? SAMPLE_ORG_UNITS[unit.parent].id : null,
    externalId: null,
    isActive: true,
    updatedAt: iso(momentAt(now, SET_UP_DAYS)),
  }));
}

function users(now: Date): UserRow[] {
  const at = iso(momentAt(now, SET_UP_DAYS));
  return Object.values(SAMPLE_PEOPLE).map((person) => ({
    id: person.id,
    username: person.username,
    displayName: person.displayName,
    email: person.email,
    jobTitle: person.jobTitle,
    role: person.role,
    isActive: true,
    managerId: person.manager ? SAMPLE_PEOPLE[person.manager].id : null,
    unitId: SAMPLE_ORG_UNITS[person.unit].id,
    createdAt: at,
    updatedAt: at,
  }));
}

/** All four rater groups: self and manager identified, peers and direct reports anonymous at the sample minimum. */
const RATER_GROUPS: readonly RaterGroupRow[] = [
  { groupType: 'SELF', isAnonymous: false, minResponses: null },
  { groupType: 'MANAGER', isAnonymous: false, minResponses: null },
  { groupType: 'PEER', isAnonymous: true, minResponses: sample.SAMPLE_MINIMUM },
  {
    groupType: 'DIRECT_REPORT',
    isAnonymous: true,
    minResponses: sample.SAMPLE_MINIMUM,
  },
];

function cycleRow(now: Date, cycle: sample.SampleCycle): CycleRow {
  const admin = SAMPLE_PEOPLE.priya.id;
  const started = cycle.status !== 'DRAFT';
  const closedAt =
    cycle.closedInDays === null ? null : iso(momentAt(now, cycle.closedInDays));
  const releasedAt =
    cycle.releasedInDays === null
      ? null
      : iso(momentAt(now, cycle.releasedInDays));
  return {
    id: cycle.id,
    name: cycle.name,
    description: cycle.description,
    status: cycle.status,
    startDate: dateAt(now, cycle.startsInDays),
    endDate: dateAt(now, cycle.endsInDays),
    surveyVersionId: sample.SAMPLE_SURVEY_VERSION_ID,
    reportTemplateVersionId: DEFAULT_REPORT_TEMPLATE_VERSION_ID,
    raterGroups: RATER_GROUPS,
    resultsStatus: closedAt === null ? null : 'NOT_COMPUTED',
    resultsComputedAt: null,
    resultsFailureReason: null,
    resultsExcludedAnswerCount: null,
    resultsReleased: releasedAt !== null,
    resultsReleaseChangedAt: releasedAt,
    resultsReleaseChangedById: releasedAt === null ? null : admin,
    createdAt: iso(momentAt(now, cycle.startsInDays - 7)),
    createdById: admin,
    activatedAt: started ? iso(momentAt(now, cycle.startsInDays)) : null,
    activatedById: started ? admin : null,
    closedAt,
    closedById: closedAt === null ? null : admin,
    archivedAt: null,
    archivedById: null,
    // The released cycle was started with the coach, so that a journey can
    // walk it. It is offered to nobody until a super administrator switches
    // the coach on for the organisation, which begins off.
    ...(releasedAt === null ? {} : { coach: true }),
  };
}

function assignmentRows(
  now: Date,
  cycle: sample.SampleCycle,
): { assignments: AssignmentRow[]; responses: ResponseRow[] } {
  const savedAt = (each: sample.SampleAssignment): Date =>
    momentAt(now, cycle.startsInDays + (each.submittedOnDay ?? 2));
  return {
    assignments: cycle.assignments.map((each) => ({
      id: each.id,
      cycleId: cycle.id,
      raterId: SAMPLE_PEOPLE[each.rater].id,
      rateeId: SAMPLE_PEOPLE[each.ratee].id,
      raterGroupType: each.group,
      status: each.status,
      submittedAt: each.status === 'SUBMITTED' ? iso(savedAt(each)) : null,
      saveCounter: each.status === 'PENDING' ? 0 : 1,
      reviewSessionId: null,
      sessionPosition: null,
    })),
    responses: cycle.assignments.flatMap((each) =>
      each.answers.map((answer) => ({
        assignmentId: each.id,
        questionId: answer.questionId,
        numericValue: answer.numericValue,
        textValue: answer.textValue,
        selectedOptionIds: answer.selectedOptionIds,
        savedAt: iso(savedAt(each)),
      })),
    ),
  };
}

/** A submission can never be later than the cycle's close: a cycle that ran long keeps its submissions inside it. */
function withinTheCycle(
  rows: AssignmentRow[],
  cycles: readonly CycleRow[],
): AssignmentRow[] {
  return rows.map((row) => {
    const closedAt = cycles.find(({ id }) => id === row.cycleId)?.closedAt;
    return row.submittedAt && closedAt && row.submittedAt > closedAt
      ? { ...row, submittedAt: closedAt }
      : row;
  });
}

export function seedState(now: Date): DemoState {
  const admin = SAMPLE_PEOPLE.priya.id;
  const setUpAt = iso(momentAt(now, SET_UP_DAYS));
  const publishedAt = iso(momentAt(now, SET_UP_DAYS + 20));
  const sampleCycles = Object.values(SAMPLE_CYCLES);
  const cycles = sampleCycles.map((cycle) => cycleRow(now, cycle));
  const work = sampleCycles.map((cycle) => assignmentRows(now, cycle));

  const state: DemoState = {
    session: null,
    settings: { supportContact: null },
    users: users(now),
    structure: SEED_STRUCTURE,
    orgUnits: orgUnits(now),
    surveys: [
      {
        id: sample.SAMPLE_SURVEY_ID,
        status: 'PUBLISHED',
        draft: null,
        editCounter: 1,
        createdAt: setUpAt,
        createdById: admin,
        updatedAt: publishedAt,
        updatedById: admin,
      },
    ],
    surveyVersions: [
      {
        id: sample.SAMPLE_SURVEY_VERSION_ID,
        surveyId: sample.SAMPLE_SURVEY_ID,
        versionNumber: 1,
        definition: sample.SAMPLE_QUESTIONNAIRE,
        checksum: surveyCanonical.checksumOf(sample.SAMPLE_QUESTIONNAIRE),
        publishedAt,
        publishedById: admin,
        withdrawnAt: null,
      },
    ],
    surveyImages: [],
    reportTemplates: [...seedReportTemplates(setUpAt)],
    reportTemplateVersions: [...seedReportTemplateVersions(setUpAt)],
    cycles,
    cycleRatees: sampleCycles.flatMap((cycle) =>
      cycle.ratees.map((key) => ({
        cycleId: cycle.id,
        userId: SAMPLE_PEOPLE[key].id,
      })),
    ),
    assignments: withinTheCycle(
      work.flatMap(({ assignments }) => assignments),
      cycles,
    ),
    reviewSessions: [],
    responses: work.flatMap(({ responses }) => responses),
    resultGroups: [],
    resultCells: [],
    exportJobs: [],
    auditEntries: [],
  };

  // What each later part of the work adds, before any result is computed.
  extendWithPeople(state, now);
  extendWithAnswering(state, now);
  extendWithTemplates(state, now);

  // The closed cycle's results, computed as closing computes them, a few
  // seconds after the close. Comments keep the order they are drawn in: the
  // same draw each time, so the seed is the same on every visit.
  for (const cycle of state.cycles) {
    if (cycle.closedAt !== null && cycle.resultsComputedAt === null) {
      storeResults(
        state,
        cycle.id,
        new Date(new Date(cycle.closedAt).getTime() + 3000),
        () => 0,
      );
    }
  }
  return state;
}
