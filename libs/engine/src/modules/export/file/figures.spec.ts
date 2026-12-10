import {
  momentInWords,
  oneDecimal,
  scaleInWords,
  productTimeParts,
  spreadInWords,
} from './figures';

describe('oneDecimal', () => {
  it('rounds half away from nought: the 3.75 that a report shows as 3.8', () => {
    expect(oneDecimal(3.75)).toBe(3.8);
    expect(oneDecimal(1.15)).toBe(1.2);
    expect(oneDecimal(2.45)).toBe(2.5);
    expect(oneDecimal(-1.15)).toBe(-1.2);
  });

  it('leaves a figure of one decimal place as it is', () => {
    expect(oneDecimal(4)).toBe(4);
    expect(oneDecimal(3.8)).toBe(3.8);
    expect(oneDecimal(3.84)).toBe(3.8);
  });
});

describe('scaleInWords', () => {
  it('writes the lowest and the highest value as "1 to 5"', () => {
    expect(scaleInWords({ min: 1, max: 5 })).toBe('1 to 5');
    expect(scaleInWords({ min: 0, max: 10 })).toBe('0 to 10');
  });
});

describe('spreadInWords', () => {
  it('writes each value with its number, in the order given, separated by semicolons', () => {
    expect(
      spreadInWords([
        ['1', 0],
        ['2', 0],
        ['3', 1],
        ['4', 2],
        ['5', 1],
      ]),
    ).toBe('1: 0; 2: 0; 3: 1; 4: 2; 5: 1');
    expect(
      spreadInWords([
        ['In person', 3],
        ['By message', 1],
      ]),
    ).toBe('In person: 3; By message: 1');
  });
});

describe('moments, in product time whatever the server’s own zone', () => {
  it('writes a moment as 26 Nov 2026, 14:30', () => {
    expect(momentInWords(new Date('2026-11-26T06:30:00.000Z'))).toBe(
      '26 Nov 2026, 14:30',
    );
  });

  it('writes the day without a leading zero, September as Sep, and midnight as 00', () => {
    expect(momentInWords(new Date('2026-12-04T06:30:00.000Z'))).toBe(
      '4 Dec 2026, 14:30',
    );
    expect(momentInWords(new Date('2026-09-05T03:00:00.000Z'))).toBe(
      '5 Sep 2026, 11:00',
    );
    expect(momentInWords(new Date('2026-11-25T16:05:00.000Z'))).toBe(
      '26 Nov 2026, 00:05',
    );
  });

  it('keeps the product’s date for a time just after midnight there', () => {
    expect(productTimeParts(new Date('2026-12-31T16:00:00.000Z'))).toEqual({
      year: 2027,
      month: 'Jan',
      day: 1,
      hour: '00',
      minute: '00',
    });
  });
});
