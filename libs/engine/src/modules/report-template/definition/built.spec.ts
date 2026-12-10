import {
  LayoutSettingNotBuilt,
  TemplateSettingNotBuilt,
} from '../../reporting/report/template/options-built';
import { STANDARD_REPORT_TEMPLATE_DEFINITION as STANDARD } from '../standard-template';
import { builtProblems, type BuiltCheck } from './built';
import { definitionWith } from './testing/definitions';

/**
 * The checks of what the report engine applies, run where a definition is
 * saved, published or bound: a setting agreed but not built becomes a problem naming it
 * at its path, rather than an `INTERNAL_ERROR` when a report is read.
 */

const refusing =
  (error: Error): BuiltCheck =>
  () => {
    throw error;
  };

describe('builtProblems', () => {
  it('the standard definition has none', () => {
    expect(builtProblems(STANDARD)).toEqual([]);
  });

  it('a setting the engine refuses is a problem naming it, at the setting', () => {
    expect(
      builtProblems(STANDARD, [
        refusing(new TemplateSettingNotBuilt('GROUP_EQUAL')),
      ]),
    ).toEqual([
      {
        path: 'scoring.combineGroups',
        message:
          'This template uses the setting GROUP_EQUAL, which is agreed but not built yet.',
      },
    ]);
  });

  it('each check is run, so every setting refused is named once', () => {
    expect(
      builtProblems(STANDARD, [
        refusing(new TemplateSettingNotBuilt('FIGURE_MINIMUM')),
        refusing(new TemplateSettingNotBuilt('FIGURE_MINIMUM')),
        refusing(new TemplateSettingNotBuilt('OWN_COMPETENCIES')),
      ]).map((p) => p.path),
    ).toEqual(['minimums.figures', 'scoring.competencies']);
  });

  it('a layout setting is a problem at the first block of its kind, or at parts', () => {
    const blockAt = STANDARD.blocks.findIndex(
      (b) => b.kind === 'WHO_RESPONDED',
    );

    expect(
      builtProblems(STANDARD, [
        refusing(new LayoutSettingNotBuilt('WHO_RESPONDED commentCounts')),
        refusing(new LayoutSettingNotBuilt('parts')),
        refusing(new LayoutSettingNotBuilt('OVERALL')),
      ]),
    ).toEqual([
      {
        path: `blocks.${blockAt}`,
        message:
          'This template uses the setting WHO_RESPONDED commentCounts, which is agreed but not built yet.',
      },
      {
        path: 'parts',
        message:
          'This template uses the setting parts, which is agreed but not built yet.',
      },
      {
        path: '',
        message:
          'This template uses the setting OVERALL, which is agreed but not built yet.',
      },
    ]);
  });

  it('any other fault is not a problem of the definition and is thrown', () => {
    expect(() =>
      builtProblems(STANDARD, [refusing(new RangeError('a fault'))]),
    ).toThrow(RangeError);
  });

  it('runs the engine’s own checks by default: an agreed option it does not apply is named', () => {
    // built the minimum for figures; a minimum for comments stays deferred.
    const problems = builtProblems(
      definitionWith({ minimums: { figures: null, comments: 5 } }),
    );

    expect(problems.map((p) => p.message).join(' ')).toMatch(/COMMENT_MINIMUM/);
    expect(problems.map((p) => p.message).join(' ')).not.toMatch(
      /score|grade|rank/i,
    );
  });
});
