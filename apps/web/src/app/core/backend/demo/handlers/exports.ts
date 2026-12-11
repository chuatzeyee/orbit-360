import {
  EXPORT_CONTENT_TYPES,
  EXPORT_FILE_LIFETIME_DAYS,
  type AuditValue,
  type CreateExportJobRequest,
  type ExportJobDetail,
  type ExportJobId,
  type IsoDateTime,
} from '@orbit360/contract';
import { exportCsvText, exportFileName, exportRows } from '@orbit360/engine';
import { FileAnswer, Refusal, refuse } from '../../answers';
import { read, write } from '../context';
import { personRefOf, userOf } from '../logic/people';
import { buildReportOf } from '../logic/report-read';
import { anId, nullOr, readBody, type Check } from '../logic/request-body';
import type { ModuleRoutes } from '../registry';
import type { CycleRow, ExportJobRow, ReadState, UserRow } from '../state';

/**
 * Exports. There is no server to make a file in the background, so a job is
 * complete from the moment it is asked for, and its file is written in the
 * browser, from the stored results, each time it is downloaded. Only CSV is
 * made here: the bundle holds no writer of workbooks, and a report prints
 * through the browser.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const csvOnly: Check = (value, path, faults) => {
  if (value !== 'CSV') {
    faults.push({
      path,
      message: 'Must be CSV: the demonstration makes no other kind of file.',
    });
  }
};

const jobNotFound = (): Refusal =>
  new Refusal('NOT_FOUND', 'This export could not be found.');

function jobOf(state: ReadState, id: string): ExportJobRow {
  const job = state.exportJobs.find((row) => row.id === id);
  if (!job) {
    throw jobNotFound();
  }
  return job;
}

/** A record the job points at, which is never deleted while the job is kept. */
function kept<T>(row: T | null | undefined): T {
  if (row === null || row === undefined) {
    throw new Error('An export job points at a record that is not kept.');
  }
  return row;
}

const cycleOfJob = (state: ReadState, job: ExportJobRow): CycleRow =>
  kept(state.cycles.find(({ id }) => id === job.cycleId));

/** The job as an administrator is sent it; expired from the moment its seven days are over. */
function detailOf(
  state: ReadState,
  job: ExportJobRow,
  now: Date,
): ExportJobDetail {
  const cycle = cycleOfJob(state, job);
  const ratee = job.rateeId === null ? null : kept(userOf(state, job.rateeId));
  return {
    id: job.id,
    cycle: { id: cycle.id, name: cycle.name },
    ratee: ratee && personRefOf(ratee),
    format: job.format,
    status: now.getTime() < Date.parse(job.expiresAt) ? 'COMPLETED' : 'EXPIRED',
    failureReason: null,
    requestedBy: personRefOf(kept(userOf(state, job.requestedById))),
    requestedAt: job.requestedAt,
    completedAt: job.completedAt,
    expiresAt: job.expiresAt,
  };
}

/** What the audit trail keeps of a request and of a download: the scope, never a result. */
function factsOf({
  cycle,
  ratee,
  format,
}: ExportJobDetail): Readonly<Record<string, AuditValue>> {
  return {
    cycleId: cycle.id,
    cycleName: cycle.name,
    scope: ratee === null ? 'CYCLE' : 'RATEE',
    ...(ratee === null
      ? {}
      : { rateeId: ratee.id, rateeName: ratee.displayName }),
    format,
  };
}

/** The ratees a file holds: the one named, or every ratee of the cycle by display name and then by username. */
function rateesToWrite(state: ReadState, job: ExportJobRow): UserRow[] {
  const listed = state.cycleRatees
    .filter(({ cycleId }) => cycleId === job.cycleId)
    .map(({ userId }) => kept(userOf(state, userId)));
  if (job.rateeId !== null) {
    return listed.filter(({ id }) => id === job.rateeId);
  }
  return [...listed].sort(
    (a, b) =>
      a.displayName.localeCompare(b.displayName, 'en') ||
      a.username.localeCompare(b.username, 'en'),
  );
}

/** The title of each question's section in the cycle's questionnaire. */
function sectionTitlesOf(
  state: ReadState,
  cycle: CycleRow,
): Record<string, string> {
  const version = kept(
    state.surveyVersions.find(({ id }) => id === cycle.surveyVersionId),
  );
  return Object.fromEntries(
    version.definition.sections.flatMap((section) =>
      section.questions.map(({ id }) => [id, section.name]),
    ),
  );
}

/** Every row of the file, each ratee's report made by the one builder a report page uses. */
function* placedRowsOf(
  state: ReadState,
  job: ExportJobRow,
): Generator<exportCsvText.PlacedRow> {
  const cycle = cycleOfJob(state, job);
  const sectionTitles = sectionTitlesOf(state, cycle);
  for (const ratee of rateesToWrite(state, job)) {
    const report = buildReportOf(state, { cycle, ratee });
    const ratingExtras = state.resultCells.filter(
      (cell) =>
        cell.cycleId === cycle.id &&
        cell.rateeId === ratee.id &&
        !cell.withheld &&
        cell.ratingCounts !== null,
    );
    const places = report.template.display.decimalPlaces;
    const source = { report, sectionTitles, ratingExtras };
    for (const row of exportRows.rowsOf(source, ratee.username)) {
      yield { row, places };
    }
  }
}

export const exportsRoutes: ModuleRoutes = {
  'POST /exports': write('HR_ADMIN', (context): ExportJobDetail => {
    const { state, now, me } = context;
    const { cycleId, rateeId, format } = readBody<CreateExportJobRequest>(
      context.body,
      { cycleId: anId, rateeId: nullOr(anId), format: csvOnly },
    );
    const cycle = state.cycles.find(({ id }) => id === cycleId);
    if (!cycle) {
      throw new Refusal('NOT_FOUND', 'This cycle could not be found.');
    }
    if (cycle.status !== 'CLOSED' && cycle.status !== 'ARCHIVED') {
      throw refuse(
        'EXPORT_CYCLE_NOT_CLOSED',
        'Results can be exported once the cycle is closed.',
      );
    }
    if (
      cycle.resultsStatus !== 'COMPUTED' ||
      cycle.resultsComputedAt === null
    ) {
      throw refuse(
        'EXPORT_RESULTS_NOT_READY',
        'The results of this cycle are not ready. Try again when they have been computed.',
      );
    }
    const listed = state.cycleRatees.some(
      (row) => row.cycleId === cycleId && row.userId === rateeId,
    );
    if (rateeId !== null && !listed) {
      throw refuse(
        'EXPORT_RATEE_NOT_IN_CYCLE',
        'This person is not a reviewee in this cycle, so there is no report to export.',
      );
    }
    const at = now.toISOString() as IsoDateTime;
    const job: ExportJobRow = {
      id: context.newId<ExportJobId>(),
      cycleId,
      rateeId,
      format,
      requestedById: me.id,
      requestedAt: at,
      completedAt: at,
      expiresAt: new Date(
        now.getTime() + EXPORT_FILE_LIFETIME_DAYS * DAY_MS,
      ).toISOString() as IsoDateTime,
    };
    state.exportJobs = [...state.exportJobs, job];
    const detail = detailOf(state, job, now);
    context.audit({
      action: 'EXPORT_REQUESTED',
      entityType: 'EXPORT_JOB',
      entityId: job.id,
      facts: factsOf(detail),
    });
    return detail;
  }),

  'GET /exports/:exportJobId': read(
    'HR_ADMIN',
    ({ state, params, now }): ExportJobDetail =>
      detailOf(state, jobOf(state, params['exportJobId']), now),
  ),

  // A write, because each download is recorded: one press is one entry.
  'POST /exports/:exportJobId/download': write(
    'HR_ADMIN',
    (context): FileAnswer => {
      const { state, params, now } = context;
      const job = jobOf(state, params['exportJobId']);
      const detail = detailOf(state, job, now);
      if (detail.status === 'EXPIRED') {
        throw refuse(
          'EXPORT_EXPIRED',
          'This file is no longer available. Export again to make a new one.',
        );
      }
      const text = exportCsvText.csvTextOf(placedRowsOf(state, job));
      const ratee = job.rateeId === null ? null : userOf(state, job.rateeId);
      const fileName = exportFileName.fileNameOf({
        cycleName: detail.cycle.name,
        rateeUsername: ratee?.username ?? null,
        format: job.format,
        requestedAt: new Date(job.requestedAt),
      });
      context.audit({
        action: 'EXPORT_DOWNLOADED',
        entityType: 'EXPORT_JOB',
        entityId: job.id,
        facts: factsOf(detail),
      });
      return new FileAnswer(
        new Blob([text], { type: EXPORT_CONTENT_TYPES[job.format] }),
        fileName,
      );
    },
  ),
};
