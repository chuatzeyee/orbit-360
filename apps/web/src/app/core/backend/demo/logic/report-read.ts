import {
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  orgUnitShort,
  type RateeReportDetail,
  type ReportCycle,
  type ReportResultsNotReadyDetails,
  type UserRole,
} from '@orbit360/contract';
import {
  reportingBoundTemplate,
  reportingReportBuilder,
  reportingSettingsCheck,
  reportingStoredResults,
  reportingSurveyShape,
} from '@orbit360/engine';
import { forbidden, refuse, type Refusal } from '../../answers';
import type { CycleRow, ReadState, UserRow } from '../state';
import { nameUnitOf, personRefOf, roleAtLeast, userOf } from './people';

/**
 * Who is given a report, and the one way a report is made. The rule is
 * decided beside the builder and never inside it, so a report is the same for
 * every reader who may read it. Exports obtain a report by `buildReportOf`
 * and by no other means.
 */

/** A report's cycle and ratee: the ratee is on the cycle's list. */
export interface ReportSubject {
  readonly cycle: CycleRow;
  readonly ratee: UserRow;
}

/**
 * The cycle and the person an address names, where the person is a ratee of
 * the cycle; `null` otherwise. No such cycle and no such ratee are never told
 * apart.
 */
export function reportSubjectOf(
  state: ReadState,
  cycleId: string,
  rateeId: string,
): ReportSubject | null {
  const cycle = state.cycles.find(({ id }) => id === cycleId);
  const ratee = userOf(state, rateeId);
  const listed = state.cycleRatees.some(
    (row) => row.cycleId === cycleId && row.userId === rateeId,
  );
  return cycle && ratee && listed ? { cycle, ratee } : null;
}

export type ReportDecision =
  | 'GIVEN'
  | 'FORBIDDEN'
  | 'REPORT_NOT_FOUND'
  | 'REPORT_CYCLE_NOT_CLOSED'
  | 'REPORT_RESULTS_NOT_READY'
  | 'REPORT_NOT_RELEASED';

type StateDecision = Exclude<
  ReportDecision,
  'FORBIDDEN' | 'REPORT_NOT_RELEASED'
>;

/**
 * Whether a cycle has reports to give at all, whoever asks: it is closed or
 * archived, and complete results are in place. This is what an administrator
 * and an export are held to.
 */
export function decideCycleState(cycle: CycleRow | null): StateDecision {
  if (!cycle) {
    return 'REPORT_NOT_FOUND';
  }
  if (cycle.status === 'DRAFT' || cycle.status === 'ACTIVE') {
    return 'REPORT_CYCLE_NOT_CLOSED';
  }
  return cycle.resultsComputedAt === null
    ? 'REPORT_RESULTS_NOT_READY'
    : 'GIVEN';
}

/**
 * Whether a report is one this person reads as its ratee or as the ratee's
 * recorded manager now, whatever role they hold: the role of manager opens
 * nothing by itself. Anything else is forbidden, whether or not the cycle,
 * the person or the report exists, and that is decided before the release.
 */
export function decideReleasedAccess(
  readerId: string,
  subject: ReportSubject | null,
): Extract<ReportDecision, 'GIVEN' | 'FORBIDDEN' | 'REPORT_NOT_RELEASED'> {
  const theirs =
    subject !== null &&
    subject.cycle.status !== 'DRAFT' &&
    (subject.ratee.id === readerId || subject.ratee.managerId === readerId);
  if (!theirs) {
    return 'FORBIDDEN';
  }
  const { cycle } = subject;
  return cycle.resultsReleased && cycle.resultsComputedAt !== null
    ? 'GIVEN'
    : 'REPORT_NOT_RELEASED';
}

/** An administrator needs a closed cycle with results and no release; anyone else is held to the release. */
export function decideReportAccess(
  reader: { readonly id: string; readonly role: UserRole },
  subject: ReportSubject | null,
): ReportDecision {
  return roleAtLeast(reader.role, 'HR_ADMIN')
    ? decideCycleState(subject?.cycle ?? null)
    : decideReleasedAccess(reader.id, subject);
}

/** The refusal a decision is answered with. */
export function refusalOf(
  decision: Exclude<ReportDecision, 'GIVEN'>,
  cycle: CycleRow | null,
): Refusal {
  switch (decision) {
    case 'FORBIDDEN':
      return forbidden();
    case 'REPORT_NOT_FOUND':
      return refuse(
        'REPORT_NOT_FOUND',
        'There is no such report. The cycle does not exist, or this person was not reviewed in it.',
      );
    case 'REPORT_CYCLE_NOT_CLOSED':
      return refuse(
        'REPORT_CYCLE_NOT_CLOSED',
        'Reports appear once the cycle is closed.',
      );
    case 'REPORT_NOT_RELEASED':
      return refuse('REPORT_NOT_RELEASED', 'This report is not released yet.');
    case 'REPORT_RESULTS_NOT_READY': {
      const resultsStatus = cycle?.resultsStatus;
      if (resultsStatus == null || resultsStatus === 'COMPUTED') {
        throw new Error('A closed cycle without results says no reason why.');
      }
      const details: ReportResultsNotReadyDetails = { resultsStatus };
      return refuse(
        'REPORT_RESULTS_NOT_READY',
        'The results of this cycle are not ready.',
        details,
      );
    }
  }
}

/** Refuses a cycle that has no reports to give: none such, not closed, or without complete results. */
export function requireResults(cycle: CycleRow | null): CycleRow {
  const decision = decideCycleState(cycle);
  if (decision !== 'GIVEN' || cycle === null) {
    throw refusalOf(decision as Exclude<StateDecision, 'GIVEN'>, cycle);
  }
  return cycle;
}

/** The cycle at the head of a report or of a row of a reader's list. */
export function reportCycleOf(cycle: CycleRow): ReportCycle {
  if (cycle.closedAt === null) {
    throw new Error('A cycle with results holds no moment of closing.');
  }
  return { id: cycle.id, name: cycle.name, closedAt: cycle.closedAt };
}

/**
 * The template version a cycle is bound to: the standard as the engine holds it, any other as stored. What is stored is
 * not trusted when it is read: the engine checks it again, and one that does not pass gives way to the standard, which the
 * report then says.
 */
export function boundTemplateOf(
  state: ReadState,
  versionId: string,
): reportingBoundTemplate.BoundTemplate {
  if (versionId === STANDARD_REPORT_TEMPLATE_VERSION_ID) {
    return reportingBoundTemplate.STANDARD_BOUND_TEMPLATE;
  }
  const version = state.reportTemplateVersions.find(
    ({ id }) => id === versionId,
  );
  const template = state.reportTemplates.find(
    ({ id }) => id === version?.templateId,
  );
  if (!version || !template) {
    throw new Error('A cycle is bound to a template version that is not kept.');
  }
  return reportingBoundTemplate.boundTemplateRead(version.definition, {
    templateId: template.id,
    templateVersionId: version.id,
    name: template.name,
    versionNumber: version.versionNumber,
    isStandard: template.isStandard,
  });
}

/** The stored results of one ratee, an identified group's rater named as they are named now. */
function storedResultsOf(
  state: ReadState,
  { cycle, ratee }: ReportSubject,
): reportingStoredResults.StoredResults {
  const theirs = (row: { cycleId: string; rateeId: string }): boolean =>
    row.cycleId === cycle.id && row.rateeId === ratee.id;
  return {
    groups: state.resultGroups.filter(theirs).map((group) => {
      const rater = userOf(state, group.attributedRaterId);
      return {
        raterGroupType: group.raterGroupType,
        outcome: group.outcome,
        responseCount: group.responseCount,
        attributedRater: rater ? personRefOf(rater) : null,
      };
    }),
    cells: state.resultCells.filter(theirs),
  };
}

/**
 * One ratee's report from the stored results, by the engine's one builder,
 * with the template version the cycle is bound to unless another is given.
 * It has no reader among its arguments.
 */
export function buildReportOf(
  state: ReadState,
  subject: ReportSubject,
  template?: reportingBoundTemplate.BoundTemplate,
): RateeReportDetail {
  const cycle = requireResults(subject.cycle);
  const { ratee } = subject;
  const version = state.surveyVersions.find(
    ({ id }) => id === cycle.surveyVersionId,
  );
  if (!version || cycle.resultsComputedAt === null) {
    throw new Error('A cycle with results is bound to no questionnaire.');
  }
  const unit = nameUnitOf(state, ratee.unitId);
  const manager = userOf(state, ratee.managerId);
  return reportingReportBuilder.buildReport(
    {
      head: {
        cycle: reportCycleOf(cycle),
        ratee: {
          id: ratee.id,
          displayName: ratee.displayName,
          jobTitle: ratee.jobTitle,
          unit: unit && orgUnitShort(unit),
          unitLevel:
            state.structure.levels.find(({ id }) => id === unit?.levelId)
              ?.singular ?? null,
        },
        resultsComputedAt: cycle.resultsComputedAt,
        resultsReleased: cycle.resultsReleased,
        recordedManager: manager ? personRefOf(manager) : null,
      },
      settings: reportingSettingsCheck.checkSettings(cycle.raterGroups),
      shape: reportingSurveyShape.surveyShapeOf(version.definition),
      results: storedResultsOf(state, subject),
    },
    template ?? boundTemplateOf(state, cycle.reportTemplateVersionId),
  );
}
