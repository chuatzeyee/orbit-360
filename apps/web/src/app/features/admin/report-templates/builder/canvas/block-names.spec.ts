import { reportDesignDefaultsBlankDesign as blank } from '@orbit360/engine';
import { newBlock } from '../model/new-block';
import { nameOf, pageNameOf, titleOf } from './block-names';

const PAGE = blank.BLANK_REPORT_DESIGN.pages[0];

describe('block names', () => {
  it('names a block by its kind, what it says and where it stands', () => {
    expect(nameOf(PAGE.blocks[0])).toBe('Heading, {RATEE_NAME}, columns 1 to 12');
    expect(nameOf({ ...newBlock('TABLE', 'b1', PAGE), col: 7, span: 6 })).toBe(
      'Table, columns 7 to 12',
    );
    expect(nameOf({ ...newBlock('SEPARATOR', 'b2', PAGE), col: 3, span: 1 })).toBe(
      'Separator, column 3',
    );
  });

  it('takes the words of a text and of a big number', () => {
    expect(titleOf(newBlock('RICH_TEXT', 'b3', PAGE))).toBe('Write here');
    expect(titleOf(newBlock('BIG_NUMBER', 'b4', PAGE))).toBe('Overall average');
  });

  it('keeps a long title short', () => {
    const long = {
      ...PAGE.blocks[0],
      text: 'A heading that goes on for a good deal longer than a name should',
    };
    expect(titleOf(long as typeof PAGE.blocks[0]).length).toBeLessThanOrEqual(
      41,
    );
  });

  it('names a repeating page by what it repeats for', () => {
    expect(pageNameOf(PAGE)).toBe(PAGE.name);
    expect(
      pageNameOf({
        ...PAGE,
        name: '{SUBJECT}',
        repeat: { over: 'SECTION', whenNone: 'SKIP', alternate: null },
      }),
    ).toBe('Each section');
  });
});
