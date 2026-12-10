import { reportDesignDefaultsBlankDesign as blank } from '@orbit360/engine';
import {
  countByPage,
  placeOfProblem,
  problemsOfBlock,
} from './problem-paths';

const DESIGN = blank.BLANK_REPORT_DESIGN;
const at = (path: string) => placeOfProblem(path, DESIGN);

describe('problem paths', () => {
  it('finds the block a problem is in, and the tab that puts it right', () => {
    expect(at('pages.1.blocks.1.motion.entrance')).toEqual({
      panel: 'MOTION',
      page: 1,
      blockId: 'anonymity-account',
    });
    expect(at('pages.0.blocks.0.query.calculation').panel).toBe('QUERY');
    expect(at('pages.0.blocks.0.text').panel).toBe('CONTENT');
    expect(at('pages.0.blocks.0.style').panel).toBe('LOOK');
    expect(at('pages.0.blocks.0')).toEqual({
      panel: 'CONTENT',
      page: 0,
      blockId: 'first-title',
    });
  });

  it('finds a page, the theme, the name and the data settings', () => {
    expect(at('pages.1.field.ink')).toEqual({
      panel: 'PAGE',
      page: 1,
      blockId: null,
    });
    expect(at('pages.1.dwellMs').panel).toBe('MOTION');
    expect(at('theme.palette.custom.light.text').panel).toBe('THEME');
    expect(at('motion.dwellMs').panel).toBe('THEME');
    expect(at('name').panel).toBe('NAME');
    expect(at('data.scoring').panel).toBe('DATA');
  });

  it('falls back to the design for a path it does not know', () => {
    expect(at('').panel).toBe('DESIGN');
    expect(at('pages').panel).toBe('DESIGN');
    expect(at('pages.9.blocks.0').panel).toBe('DESIGN');
    expect(at('pages.0.blocks.9.text')).toEqual({
      panel: 'PAGE',
      page: 0,
      blockId: null,
    });
  });

  it('counts the problems of each page and lists those of a block', () => {
    const problems = [
      { path: 'pages.0.blocks.0.text', message: 'a' },
      { path: 'pages.0.field.ink', message: 'b' },
      { path: 'pages.1.blocks.10.text', message: 'c' },
      { path: 'theme.palette', message: 'd' },
    ];
    expect(countByPage(problems, 2)).toEqual([2, 1]);
    expect(problemsOfBlock(problems, 0, 0)).toEqual([problems[0]]);
    expect(problemsOfBlock(problems, 1, 1)).toEqual([]);
  });
});
