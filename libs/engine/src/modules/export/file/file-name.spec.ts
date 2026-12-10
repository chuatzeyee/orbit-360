import { fileNameOf } from './file-name';

const REQUESTED = new Date('2026-11-26T06:30:00.000Z');
const job = (given: Partial<Parameters<typeof fileNameOf>[0]> = {}) => ({
  cycleName: 'Mid-year 360 2026',
  rateeUsername: null,
  format: 'XLSX' as const,
  requestedAt: REQUESTED,
  ...given,
});

describe('fileNameOf', () => {
  it('is the example of the rule for a whole cycle', () => {
    expect(fileNameOf(job())).toBe(
      'orbit360-mid-year-360-2026-all-26Nov2026-1430.xlsx',
    );
  });

  it('names one reviewee by their username, and a CSV file by its extension', () => {
    expect(fileNameOf(job({ rateeUsername: 'Tan.WL_2', format: 'CSV' }))).toBe(
      'orbit360-mid-year-360-2026-tan-wl-2-26Nov2026-1430.csv',
    );
  });

  it('names a PDF by its extension', () => {
    expect(fileNameOf(job({ rateeUsername: 'tan.wl', format: 'PDF' }))).toBe(
      'orbit360-mid-year-360-2026-tan-wl-26Nov2026-1430.pdf',
    );
  });

  it('writes a day below ten in two digits, and the time on the 24-hour clock in product time', () => {
    // 3 Dec 2026 at 09:05 in product time is 01:05 at Greenwich.
    expect(
      fileNameOf(job({ requestedAt: new Date('2026-12-03T01:05:00.000Z') })),
    ).toBe('orbit360-mid-year-360-2026-all-03Dec2026-0905.xlsx');
    expect(
      fileNameOf(job({ requestedAt: new Date('2026-12-31T16:00:00.000Z') })),
    ).toContain('-01Jan2027-0000.');
  });

  it('replaces every run of other characters by one hyphen and removes hyphens at either end', () => {
    expect(fileNameOf(job({ cycleName: '  ¡Mid–year: 360 / 2026!  ' }))).toBe(
      'orbit360-mid-year-360-2026-all-26Nov2026-1430.xlsx',
    );
  });

  it('uses the word "cycle" for a name of nothing but symbols or another script, and "reviewee" for such a username', () => {
    expect(fileNameOf(job({ cycleName: '年中 360° 评估 —' }))).toBe(
      'orbit360-360-all-26Nov2026-1430.xlsx',
    );
    expect(
      fileNameOf(job({ cycleName: '年中评估 ///', rateeUsername: '陈伟' })),
    ).toBe('orbit360-cycle-reviewee-26Nov2026-1430.xlsx');
  });

  it('cuts a long cycle name at 40 characters and a long username at 30, leaving no hyphen at the cut', () => {
    const name = fileNameOf(
      job({
        cycleName: 'Annual governance and management review of 2026 to 2027',
        rateeUsername: 'a-very-long-username-indeed-for-one-person',
      }),
    );

    expect(name).toBe(
      'orbit360-annual-governance-and-management-review-a-very-long-username-indeed-fo-26Nov2026-1430.xlsx',
    );
    expect('annual-governance-and-management-review-').toHaveLength(40);
  });

  it('holds nothing but letters, digits, hyphens and one full stop, so it needs no encoding in a header', () => {
    const hostile = fileNameOf(
      job({
        cycleName: '"; filename=evil.exe\r\nX: y',
        rateeUsername: '../../etc',
      }),
    );

    expect(hostile).toMatch(/^[A-Za-z0-9-]+\.[a-z]+$/);
    expect(hostile).toBe(
      'orbit360-filename-evil-exe-x-y-etc-26Nov2026-1430.xlsx',
    );
  });
});
