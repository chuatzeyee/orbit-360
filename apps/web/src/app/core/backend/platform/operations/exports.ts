import {
  EXPORT_CONTENT_TYPES,
  EXPORT_FILE_LIFETIME_DAYS,
  isId,
  type CycleRateeSummary,
  type ExportJobDetail,
  type ExportJobId,
  type IsoDateTime,
  type PersonRef,
} from '@orbit360/contract';
import { exportCsvText, exportFileName, exportRows } from '@orbit360/engine';
import { FileAnswer, Refusal, invalid } from '../../demo/answers';
import {
  frameOf,
  reportOf,
  type WireReport,
  type WireReportFrame,
} from '../adapters/reports';
import { fieldsOf, type Asked, type Built } from '../context';

/**
 * Exports on the platform: a CSV file, made in the browser from the rows the
 * database gives an administrator (and records giving). There is no job on a
 * server: the file is made at once and kept for as long as the page is, so
 * the three operations of the contract answer from memory.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

interface KeptExport {
  readonly detail: ExportJobDetail;
  readonly text: string;
  readonly fileName: string;
}

const keyOf = (id: string): string => `export:${id}`;

const jobNotFound = (): Refusal =>
  new Refusal('NOT_FOUND', 'This export could not be found.');

function keptExport(asked: Asked): KeptExport {
  const job = asked.memory.get(keyOf(asked.params['exportJobId']));
  if (!job) {
    throw jobNotFound();
  }
  return job as KeptExport;
}

interface WireExport extends WireReportFrame {
  readonly cycle: { readonly id: string; readonly name: string };
  readonly reports: readonly WireReport[];
}

/** The rows of every report asked for, each with the decimal places of its template. */
function* placedRowsOf(
  read: WireExport,
  usernames: ReadonlyMap<string, string>,
): Generator<exportCsvText.PlacedRow> {
  const frame = frameOf(read);
  const sectionTitles = Object.fromEntries(
    frame.definition.sections.flatMap((section) =>
      section.questions.map(({ id }) => [id, section.name]),
    ),
  );
  for (const wire of read.reports) {
    const report = reportOf(frame, wire);
    const ratingExtras = wire.results.cells.filter(
      (cell) => !cell.withheld && cell.ratingCounts !== null,
    );
    const places = report.template.display.decimalPlaces;
    for (const row of exportRows.rowsOf(
      { report, sectionTitles, ratingExtras },
      usernames.get(wire.head.ratee.id) ?? '',
    )) {
      yield { row, places };
    }
  }
}

export const createExport: Built = async (asked): Promise<ExportJobDetail> => {
  const { cycleId, rateeId, format } = fieldsOf(asked.body);
  if (!isId(cycleId)) {
    throw invalid('cycleId', 'Must be a well-formed identifier.');
  }
  if (rateeId !== null && !isId(rateeId)) {
    throw invalid('rateeId', 'Must be a well-formed identifier, or null.');
  }
  if (format !== 'CSV') {
    throw invalid('format', 'Must be CSV: no other kind of file is made here.');
  }
  // Audited by the database before the rows leave it.
  const read = await asked.call<WireExport>('cycle_export_rows', {
    cycle_id: cycleId,
    ratee_id: rateeId,
  });
  // The reviewees' usernames, which the rows of a report do not carry.
  const listed = await asked.call<{ readonly items: readonly CycleRateeSummary[] }>(
    'cycle_ratees',
    { cycle_id: cycleId },
  );
  const usernames = new Map<string, string>(
    listed.items.map(({ ratee }) => [ratee.id, ratee.username]),
  );
  const me = await asked.call<PersonRef>('me');
  const at = asked.now.toISOString() as IsoDateTime;
  const one = rateeId === null ? null : read.reports[0]?.head.ratee;
  const detail: ExportJobDetail = {
    id: asked.newId() as ExportJobId,
    cycle: { id: read.cycle.id, name: read.cycle.name } as ExportJobDetail['cycle'],
    ratee: one ? { id: one.id, displayName: one.displayName } : null,
    format: 'CSV',
    status: 'COMPLETED',
    failureReason: null,
    requestedBy: { id: me.id, displayName: me.displayName },
    requestedAt: at,
    completedAt: at,
    expiresAt: new Date(
      asked.now.getTime() + EXPORT_FILE_LIFETIME_DAYS * DAY_MS,
    ).toISOString() as IsoDateTime,
  };
  asked.memory.set(keyOf(detail.id), {
    detail,
    text: exportCsvText.csvTextOf(placedRowsOf(read, usernames)),
    fileName: exportFileName.fileNameOf({
      cycleName: read.cycle.name,
      rateeUsername: one ? (usernames.get(one.id) ?? null) : null,
      format: 'CSV',
      requestedAt: asked.now,
    }),
  } satisfies KeptExport);
  return detail;
};

export const exportJob: Built = (asked) =>
  Promise.resolve(keptExport(asked).detail);

export const downloadExport: Built = (asked) => {
  const { text, fileName } = keptExport(asked);
  return Promise.resolve(
    new FileAnswer(
      new Blob([text], { type: EXPORT_CONTENT_TYPES.CSV }),
      fileName,
    ),
  );
};
