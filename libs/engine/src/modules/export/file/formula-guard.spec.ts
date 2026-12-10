import { guarded } from './formula-guard';

describe('guarded', () => {
  it.each([
    ['=', '=SUM(A1:A9)'],
    ['+', '+44 20 7946 0958'],
    ['-', '- listens before deciding'],
    ['@', '@everyone'],
    ['a tab', '\tindented'],
    ['a carriage return', '\rnext line'],
  ])(
    'a text that begins with %s gains one apostrophe and is otherwise unaltered',
    (_name, text) => {
      expect(guarded(text)).toBe(`'${text}`);
    },
  );

  it.each([
    'Communicates clearly',
    'She said "=1+1" in the meeting',
    ' =not at the start',
    '陈伟 说得很清楚',
    'நன்றாக விளக்குகிறார்',
    "'already quoted",
    '1: 0; 2: 1',
    '',
  ])('leaves %p as it is', (text) => {
    expect(guarded(text)).toBe(text);
  });

  it('adds the apostrophe once, however many of the characters follow', () => {
    expect(guarded('==+@')).toBe("'==+@");
  });
});
