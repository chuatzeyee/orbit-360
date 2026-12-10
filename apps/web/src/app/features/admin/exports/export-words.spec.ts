import {
  EXPORT_FAILURE_REASONS,
  EXPORT_JOB_STATUSES,
  EXP_ERROR_CODES,
  PLATFORM_ERROR_CODES,
  type ExportFailureReason,
} from '@orbit360/contract';
import { NoAnswer } from '../../../core/api/api-failure';
import {
  FAILURE,
  FORMAT,
  KEPT_AND_ANONYMOUS,
  MENU_WORD,
  STATUS,
  TABLE_FORMATS,
  downloadLabel,
  exportLabel,
  refusalWords,
  staleWords,
  standingLine,
  whatIsExported,
} from './export-words';
import {
  CYCLE,
  EXPIRES_AT,
  RATEE,
  aJob,
  completed,
  refusedWith,
} from './export.testing';

/** A date is printed with spaces that do not break; here they are read as plain ones. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

/** What happened and what to do, as the person reads them: one after the other. */
const said = ({ happened, next }: { happened: string; next: string | null }) =>
  plain(next ? `${happened} ${next}` : happened);

describe('the words of an export', () => {
  describe('a status is a shape and a word', () => {
    it('gives each of the five statuses its shape and word, and Expired no shape', () => {
      expect(STATUS).toEqual({
        QUEUED: { shape: 'hollow', word: 'Queued' },
        PROCESSING: { shape: 'half', word: 'Processing' },
        COMPLETED: { shape: 'filled', word: 'Completed' },
        FAILED: { shape: 'alert', word: 'Failed' },
        EXPIRED: { shape: 'plain', word: 'Expired' },
      });
      expect(Object.keys(STATUS).sort()).toEqual(
        [...EXPORT_JOB_STATUSES].sort(),
      );
    });
  });

  describe('a failed job says what happened and what to do', () => {
    const SENTENCES: Record<ExportFailureReason, [string, string]> = {
      INTERRUPTED_BY_RESTART: [
        'Orbit 360 restarted',
        'Orbit 360 restarted while this export was being prepared. Export it again.',
      ],
      RESULTS_NOT_AVAILABLE: [
        'Results being updated',
        'The results of this cycle were being updated. Wait until they are ready, then export it again.',
      ],
      TOO_LARGE: [
        'Export too large',
        'This export is larger than Orbit 360 allows (500,000 rows or 100 MB). Export reviewees one at a time.',
      ],
      TIMED_OUT: [
        'Took too long',
        'This export took too long and was stopped. Export it again. If it fails again, export reviewees one at a time and report it.',
      ],
      STORAGE_UNAVAILABLE: [
        'File could not be saved',
        'The file could not be saved. Export it again in a few minutes. If it fails again, report it.',
      ],
      UNEXPECTED_ERROR: [
        'Unexpected failure',
        'This export stopped unexpectedly. Export it again. If it fails again, report it.',
      ],
    };

    it.each(EXPORT_FAILURE_REASONS)(
      '%s has its label and its sentence, and never shows the stored value',
      (reason) => {
        const [label, sentence] = SENTENCES[reason];

        expect(FAILURE[reason].label).toBe(label);
        expect(said(FAILURE[reason])).toBe(sentence);
        expect(`${label} ${sentence}`).not.toContain(reason);
        expect(`${label} ${sentence}`).not.toMatch(/[A-Z]{2,}_/);
      },
    );

    it('says that Orbit 360 restarted while the export was being prepared', () => {
      expect(FAILURE.INTERRUPTED_BY_RESTART.happened).toBe(
        'Orbit 360 restarted while this export was being prepared.',
      );
    });
  });

  describe('a refused request, in words chosen from its code', () => {
    it.each([
      [
        'EXPORT_CYCLE_NOT_CLOSED',
        'Results can be exported once the cycle is closed.',
      ],
      [
        'EXPORT_RESULTS_NOT_READY',
        'The results of this cycle are not ready. Try again once they are computed.',
      ],
      [
        'EXPORT_RATEE_NOT_IN_CYCLE',
        'This person is not a reviewee in this cycle.',
      ],
      [
        'EXPORT_LIMIT_REACHED',
        'You already have three exports being prepared. Wait for one to finish, then try again.',
      ],
      ['EXPORT_ALREADY_IN_PROGRESS', 'This export is already being prepared.'],
      ['NOT_FOUND', 'This cycle could not be found.'],
      ['FORBIDDEN', 'You no longer have access to exports.'],
      [
        'RATE_LIMITED',
        'Too many requests. Try again in a minute.',
      ],
      [
        'SERVICE_UNAVAILABLE',
        'Orbit 360 is restarting. Try again in a minute.',
      ],
    ] as const)('%s', (code, sentence) => {
      expect(said(refusalWords('REQUEST', refusedWith(code)))).toBe(sentence);
    });

    it.each([
      'VALIDATION_FAILED',
      'MALFORMED_REQUEST',
      'REQUEST_HEADER_MISSING',
      'UNSUPPORTED_MEDIA_TYPE',
      'PAYLOAD_TOO_LARGE',
      'INTERNAL_ERROR',
      // A code of another feature, which this request is never refused with.
      'SURVEY_TITLE_TAKEN',
    ] as const)(
      'a failure nobody foresaw (%s) says what failed and gives the reference to quote',
      (code) => {
        expect(said(refusalWords('REQUEST', refusedWith(code)))).toBe(
          'The export could not be started. Try again. If it keeps happening, quote this reference: req-9.',
        );
      },
    );
  });

  describe('a refused download, in words chosen from its code', () => {
    it.each([
      ['EXPORT_NOT_READY', 'This file is not ready to download.'],
      [
        'EXPORT_EXPIRED',
        'This file is no longer available. Files are kept for seven days.',
      ],
      ['NOT_FOUND', 'This export could not be found.'],
      ['FORBIDDEN', 'You no longer have access to exports.'],
      [
        'RATE_LIMITED',
        'Too many requests. Try again in a minute.',
      ],
      [
        'INTERNAL_ERROR',
        'The download failed. Try again. If it keeps happening, quote this reference: req-9.',
      ],
    ] as const)('%s', (code, sentence) => {
      expect(said(refusalWords('DOWNLOAD', refusedWith(code)))).toBe(sentence);
    });
  });

  it('every code of this feature and of the platform has words, and none is the server’s', () => {
    for (const action of ['REQUEST', 'DOWNLOAD'] as const) {
      for (const code of [...EXP_ERROR_CODES, ...PLATFORM_ERROR_CODES]) {
        const words = said(refusalWords(action, refusedWith(code)));

        expect(words.length).toBeGreaterThan(10);
        expect(words).not.toContain('A sentence from the server.');
        expect(words).not.toContain(code);
      }
    }
  });

  it('a call that had no answer says that Orbit 360 could not be reached', () => {
    for (const action of ['REQUEST', 'DOWNLOAD'] as const) {
      expect(said(refusalWords(action, new NoAnswer()))).toBe(
        'Orbit 360 could not be reached. Check your connection and try again.',
      );
    }
  });

  it('a failure with no reference to quote does not pretend to have one', () => {
    expect(said(refusalWords('DOWNLOAD', new Error('anything')))).toBe(
      'The download failed. Try again. If it keeps happening, report it.',
    );
  });

  describe('what is exported, in words', () => {
    it('names the reviewee and the cycle for one report', () => {
      expect(whatIsExported(CYCLE, RATEE)).toBe(
        'The report for Tansy Wynn Lowe in Mid-year 360 review 2026',
      );
    });

    it('says that a whole cycle covers every reviewee', () => {
      expect(whatIsExported(CYCLE, null)).toBe(
        "Every reviewee's report in Mid-year 360 review 2026",
      );
    });
  });

  it('says that the file follows the same anonymity rule and is kept for seven days', () => {
    expect(KEPT_AND_ANONYMOUS).toBe(
      'The file holds only what the report shows. It is kept for seven days.',
    );
  });

  describe('where a job stands, in a sentence', () => {
    it('says until when a completed file is available, in product time', () => {
      expect(plain(standingLine(completed({ expiresAt: EXPIRES_AT })))).toBe(
        'Available until 3 Dec 2026, 14:30.',
      );
    });

    it('says that a queued or a processing job can be left to carry on', () => {
      expect(standingLine(aJob({ status: 'QUEUED' }))).toBe(
        'Exports are prepared one at a time. You can close this.',
      );
      expect(standingLine(aJob({ status: 'PROCESSING' }))).toBe(
        'The file is being prepared. You can close this.',
      );
    });

    it('says that an expired file is no longer available', () => {
      expect(standingLine(completed({ status: 'EXPIRED' }))).toBe(
        'This file is no longer available.',
      );
    });

    it('gives a failed job the sentence of its reason', () => {
      expect(
        standingLine(
          aJob({ status: 'FAILED', failureReason: 'STORAGE_UNAVAILABLE' }),
        ),
      ).toBe(
        'The file could not be saved. Export it again in a few minutes. If it fails again, report it.',
      );
    });
    it('gives a failed job that carries no reason the sentence of an unexpected failure', () => {
      expect(standingLine(aJob({ status: 'FAILED' }))).toBe(
        'This export stopped unexpectedly. Export it again. If it fails again, report it.',
      );
    });
  });

  it('names the download by its format', () => {
    expect(downloadLabel('XLSX')).toBe('Download XLSX');
    expect(downloadLabel('CSV')).toBe('Download CSV');
    expect(downloadLabel('PDF')).toBe('Download PDF');
  });

  it('has a word for each of the three formats, on screen and in the menu', () => {
    expect(FORMAT).toEqual({ CSV: 'CSV', XLSX: 'XLSX', PDF: 'PDF' });
    expect(MENU_WORD).toEqual({
      CSV: 'CSV file',
      XLSX: 'XLSX workbook',
      PDF: 'PDF document',
    });
  });

  it('names the control by what it offers: one format in full, or the table formats after "Export"', () => {
    expect(exportLabel(['PDF'])).toEqual({ shown: 'Export PDF', rest: '' });
    expect(TABLE_FORMATS).toEqual(['CSV', 'XLSX']);
    expect(exportLabel(TABLE_FORMATS)).toEqual({
      shown: 'Export',
      rest: ' as CSV or XLSX',
    });
  });

  it('says only that the status could not be read where it was never read', () => {
    expect(staleWords(null)).toEqual({
      happened: 'The status could not be loaded.',
      next: null,
    });
  });

  it('says that the status could not be read and when it was last known', () => {
    // 14:32 in product time.
    expect(said(staleWords(new Date('2026-11-26T06:32:10.000Z')))).toBe(
      'The status could not be loaded. Last known at 14:32.',
    );
  });
});
