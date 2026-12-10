import {
  EXPORT_FILE_LIFETIME_DAYS,
  type ExportJobDetail,
} from '@orbit360/contract';
import { CYCLES, NOW, PEOPLE, harness, type Harness } from '../testing/harness';

const CLOSED = CYCLES.closed.id;
const ACTIVE = CYCLES.active.id;
const NOBODY = '99999999-0000-4000-8000-000000000001';
const DAY = 24 * 60 * 60 * 1000;
const HEADER =
  'Cycle,Reviewee,Reviewee username,Row,Section,Question number,Question,Category,Question type,Rater group,Reviewer,Shown,Why not shown,Responses,Average,Median,Most common,Scale,Spread,Comment';

const wholeCycle = { cycleId: CLOSED, rateeId: null, format: 'CSV' };

/** Requests an export as the HR administrator and gives the job. */
function requested(demo: Harness, body: object = wholeCycle): ExportJobDetail {
  const answered = demo.post<ExportJobDetail>('/exports', body);
  expect(answered.status).toBe(200);
  return answered.data;
}

/** Downloads a job's file: the answer as the backend gives it, outside the envelope. */
function downloaded(demo: Harness, jobId: string) {
  return demo.backend.answer({
    method: 'POST',
    path: `/exports/${jobId}/download`,
    query: new Map(),
    body: null,
  });
}

/** A blob's bytes, read the way the test's environment allows. */
function bytesOf(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer().then((buffer) => new Uint8Array(buffer));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

/** The file's bytes, and its lines without the byte-order mark. */
async function fileOf(demo: Harness, jobId: string) {
  const answered = downloaded(demo, jobId);
  expect(answered.status).toBe(200);
  const blob = answered.body as Blob;
  const bytes = await bytesOf(blob);
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  return {
    answered,
    blob,
    bytes,
    lines: text.slice(1).split('\r\n').slice(0, -1),
  };
}

describe('who may export', () => {
  it('refuses anyone who is not signed in', () => {
    const demo = harness();
    expect(demo.post('/exports', wholeCycle).status).toBe(401);
    expect(demo.get(`/exports/${NOBODY}`).status).toBe(401);
    expect(demo.post(`/exports/${NOBODY}/download`).status).toBe(401);
  });

  it.each(['kofi', 'tomasz'] as const)(
    'forbids %s, who is no administrator, every operation',
    (person) => {
      const demo = harness().as('priya');
      const job = requested(demo);
      demo.as(person);
      expect(demo.post('/exports', wholeCycle).error?.code).toBe('FORBIDDEN');
      expect(demo.get(`/exports/${job.id}`).error?.code).toBe('FORBIDDEN');
      expect(demo.post(`/exports/${job.id}/download`).error?.code).toBe(
        'FORBIDDEN',
      );
    },
  );
});

describe('requesting an export', () => {
  it('makes a job that is complete at once and kept for seven days', () => {
    const demo = harness().as('priya');
    const job = requested(demo);
    expect(job).toMatchObject({
      cycle: { id: CLOSED, name: 'Spring feedback round' },
      ratee: null,
      format: 'CSV',
      status: 'COMPLETED',
      failureReason: null,
      requestedBy: {
        id: PEOPLE.priya.id,
        displayName: PEOPLE.priya.displayName,
      },
      requestedAt: NOW.toISOString(),
      completedAt: NOW.toISOString(),
      expiresAt: new Date(
        NOW.getTime() + EXPORT_FILE_LIFETIME_DAYS * DAY,
      ).toISOString(),
    });
    expect(demo.backend.store.read().exportJobs).toHaveLength(1);
  });

  it('names the one reviewee of an export of one report', () => {
    const demo = harness().as('morgan');
    const job = requested(demo, { ...wholeCycle, rateeId: PEOPLE.kofi.id });
    expect(job.ratee).toEqual({
      id: PEOPLE.kofi.id,
      displayName: PEOPLE.kofi.displayName,
    });
  });

  it('records the request in the audit trail, with the scope and no result', () => {
    const demo = harness().as('priya');
    const job = requested(demo, { ...wholeCycle, rateeId: PEOPLE.kofi.id });
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'EXPORT_REQUESTED',
      entityType: 'EXPORT_JOB',
      entityId: job.id,
      actorId: PEOPLE.priya.id,
      facts: {
        cycleId: CLOSED,
        cycleName: 'Spring feedback round',
        scope: 'RATEE',
        rateeId: PEOPLE.kofi.id,
        format: 'CSV',
      },
    });
  });

  it.each(['XLSX', 'PDF'])(
    'does not offer %s in the demonstration',
    (format) => {
      const demo = harness().as('priya');
      const answered = demo.post('/exports', { ...wholeCycle, format });
      expect(answered.status).toBe(400);
      expect(answered.error?.code).toBe('VALIDATION_FAILED');
      expect(answered.error?.details).toMatchObject({
        fields: [{ path: 'format' }],
      });
      expect(demo.backend.store.read().exportJobs).toHaveLength(0);
    },
  );

  it('refuses a body that leaves the scope out, or holds a field it does not know', () => {
    const demo = harness().as('priya');
    const noScope = demo.post('/exports', { cycleId: CLOSED, format: 'CSV' });
    expect(noScope.error?.details).toMatchObject({
      fields: [{ path: 'rateeId' }],
    });
    expect(
      demo.post('/exports', { ...wholeCycle, requestedById: NOBODY }).error
        ?.code,
    ).toBe('VALIDATION_FAILED');
  });

  it('refuses a cycle that does not exist, one that is not closed, and a person who was not reviewed', () => {
    const demo = harness().as('priya');
    const code = (body: object) => demo.post('/exports', body).error?.code;
    expect(code({ ...wholeCycle, cycleId: NOBODY })).toBe('NOT_FOUND');
    expect(code({ ...wholeCycle, cycleId: ACTIVE })).toBe(
      'EXPORT_CYCLE_NOT_CLOSED',
    );
    expect(code({ ...wholeCycle, rateeId: PEOPLE.priya.id })).toBe(
      'EXPORT_RATEE_NOT_IN_CYCLE',
    );
    expect(demo.backend.store.read().exportJobs).toHaveLength(0);
  });

  it('refuses a closed cycle whose results are not in place', () => {
    const demo = harness().as('priya');
    demo.backend.store.apply((draft) => {
      draft.cycles = draft.cycles.map((cycle) =>
        cycle.id === CLOSED
          ? { ...cycle, resultsStatus: 'COMPUTING', resultsComputedAt: null }
          : cycle,
      );
    });
    const answered = demo.post('/exports', wholeCycle);
    expect(answered.status).toBe(409);
    expect(answered.error?.code).toBe('EXPORT_RESULTS_NOT_READY');
  });
});

describe('reading an export job', () => {
  it('gives the job to any administrator, and survives a reload', () => {
    const demo = harness().as('priya');
    const job = requested(demo);
    demo.backend.store.reload();
    demo.as('morgan');
    expect(demo.get<ExportJobDetail>(`/exports/${job.id}`).data).toEqual(job);
  });

  it('answers that there is no such job', () => {
    const answered = harness().as('priya').get(`/exports/${NOBODY}`);
    expect(answered.status).toBe(404);
    expect(answered.error?.code).toBe('NOT_FOUND');
  });

  it('says the job has expired once seven days have passed', () => {
    const demo = harness().as('priya');
    const job = requested(demo);
    demo.at(new Date(NOW.getTime() + EXPORT_FILE_LIFETIME_DAYS * DAY - 1));
    expect(demo.get<ExportJobDetail>(`/exports/${job.id}`).data.status).toBe(
      'COMPLETED',
    );
    demo.at(new Date(NOW.getTime() + EXPORT_FILE_LIFETIME_DAYS * DAY));
    expect(demo.get<ExportJobDetail>(`/exports/${job.id}`).data.status).toBe(
      'EXPIRED',
    );
    const refused = demo.post(`/exports/${job.id}/download`);
    expect(refused.status).toBe(410);
    expect(refused.error?.code).toBe('EXPORT_EXPIRED');
  });
});

describe('downloading the file', () => {
  it('is a CSV file in UTF-8 with the byte-order mark, the header row and a name built from stored values', async () => {
    const demo = harness().as('priya');
    const job = requested(demo);
    const { answered, blob, bytes, lines } = await fileOf(demo, job.id);
    expect(blob.type).toBe('text/csv; charset=utf-8');
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(lines[0]).toBe(HEADER);
    expect(answered.headers['Content-Disposition']).toMatch(
      /^attachment; filename\*=UTF-8''orbit360-spring-feedback-round-all-\d{2}[A-Z][a-z]{2}\d{4}-\d{4}\.csv$/,
    );
  });

  it('holds every reviewee of the cycle in the order of their names, one Overall row each', async () => {
    const demo = harness().as('priya');
    const { lines } = await fileOf(demo, requested(demo).id);
    const overall = lines.filter((line) => line.split(',')[3] === 'Overall');
    const names = overall.map((line) => line.split(',')[1]);
    expect(names).toEqual(
      [PEOPLE.tomasz, PEOPLE.ines, PEOPLE.kofi, PEOPLE.mei, PEOPLE.jonas]
        .map(({ displayName }) => displayName)
        .sort((a, b) => a.localeCompare(b, 'en')),
    );
  });

  it('holds one reviewee only where the job names one', async () => {
    const demo = harness().as('priya');
    const job = requested(demo, { ...wholeCycle, rateeId: PEOPLE.kofi.id });
    const { answered, lines } = await fileOf(demo, job.id);
    expect(lines.length).toBeGreaterThan(2);
    for (const line of lines.slice(1)) {
      expect(line.split(',').slice(0, 3)).toEqual([
        'Spring feedback round',
        PEOPLE.kofi.displayName,
        PEOPLE.kofi.username,
      ]);
    }
    expect(answered.headers['Content-Disposition']).not.toContain('-all-');
  });

  it('writes nothing but the reason of a group the report withholds', async () => {
    const demo = harness().as('priya');
    const job = requested(demo, { ...wholeCycle, rateeId: PEOPLE.mei.id });
    const { lines } = await fileOf(demo, job.id);
    const peers = lines.filter((line) => line.includes(',Peers,'));
    expect(peers.length).toBeGreaterThan(0);
    for (const line of peers) {
      // Shown is No; after the reason every figure, the spread and the comment are empty.
      expect(line).toMatch(/,Peers,,No,.+,,,,,[^,]*,,$/);
    }
  });

  it('records each download in the audit trail', () => {
    const demo = harness().as('priya');
    const job = requested(demo);
    demo.as('morgan');
    expect(downloaded(demo, job.id).status).toBe(200);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'EXPORT_DOWNLOADED',
      entityType: 'EXPORT_JOB',
      entityId: job.id,
      actorId: PEOPLE.morgan.id,
      facts: { scope: 'CYCLE', format: 'CSV' },
    });
  });

  it('answers that there is no such job', () => {
    expect(
      harness().as('priya').post(`/exports/${NOBODY}/download`).error?.code,
    ).toBe('NOT_FOUND');
  });
});
