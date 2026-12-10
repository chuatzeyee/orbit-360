import { HEADINGS, type ExportRow } from './columns';
import { BYTE_ORDER_MARK, csvTextOf } from './csv-text';

const ROW: ExportRow = {
  cycle: 'Spring round',
  reviewee: 'Ada Example',
  revieweeUsername: 'ada',
  row: 'Question',
  section: null,
  questionNumber: 2,
  question: 'Listens, and says "thank you"',
  category: null,
  questionType: 'Rating',
  raterGroup: 'Peers',
  reviewer: null,
  shown: 'Yes',
  whyNotShown: null,
  responses: 3,
  average: 3.8,
  median: 4,
  mostCommon: 4,
  scale: '1 to 5',
  spread: '3: 1; 4: 2',
  comment: 'First line\nsecond line',
};

describe('a CSV file as text', () => {
  it('has the byte-order mark and the header row even with no data row', () => {
    expect(csvTextOf([])).toBe(`${BYTE_ORDER_MARK}${HEADINGS.join(',')}\r\n`);
  });

  it('ends every line with a carriage return and a line feed', () => {
    const text = csvTextOf([
      { row: { ...ROW, comment: null, question: 'Plain' }, places: 1 },
    ]);
    expect(text.split('\r\n')).toHaveLength(3);
    expect(text.endsWith('\r\n')).toBe(true);
  });

  it('quotes a field only when it must, doubling a quotation mark inside it', () => {
    const [, line] = csvTextOf([{ row: ROW, places: 1 }]).split('\r\n', 2);
    expect(line).toContain('"Listens, and says ""thank you"""');
    expect(line).toContain(',Spring round'.slice(1));
    expect(line.startsWith('Spring round,Ada Example,ada,Question,,2,')).toBe(
      true,
    );
    expect(csvTextOf([{ row: ROW, places: 1 }])).toContain(
      '"First line\nsecond line"',
    );
  });

  it('writes the average at the places given, the middle to one place, and an empty field for nothing', () => {
    const fields = (places: 0 | 1 | 2): string[] =>
      csvTextOf([{ row: { ...ROW, question: 'Plain', comment: null }, places }])
        .split('\r\n')[1]
        .split(',');
    expect(fields(2).slice(13, 17)).toEqual(['3', '3.80', '4.0', '4']);
    expect(fields(1)[14]).toBe('3.8');
    expect(fields(2)[4]).toBe('');
    expect(fields(2)[19]).toBe('');
  });
});
