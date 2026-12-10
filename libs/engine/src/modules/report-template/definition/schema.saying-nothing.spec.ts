import { RBL_OPTIONS, type ReportTemplateDefinition } from '@orbit360/contract';
import { checksumOf } from './canonical';
import { checkDefinition, optionsUsedBy } from './schema';
import {
  STANDARD_REPORT_TEMPLATE_CHECKSUM,
  STANDARD_REPORT_TEMPLATE_DEFINITION,
} from '../standard-template';

/**
 * The setting for comments that say nothing:
 * absent, `KEEP` or `LEAVE_OUT`; anything else refused; `LEAVE_OUT` gated as
 * the option `LEAVE_OUT_SAYING_NOTHING`. A definition written before an earlier decision
 * has no such field and still passes, with its checksum unchanged.
 */

const withSetting = (value: unknown): unknown => ({
  ...STANDARD_REPORT_TEMPLATE_DEFINITION,
  commentsSayingNothing: value,
});

const STANDARD_ONLY = ['POOLED', 'SAME_AS_COMPETENCY', 'NATIVE'] as const;

describe('the setting for comments that say nothing', () => {
  it('passes a definition without it, as every one written before an earlier decision, the standard’s checksum unchanged', () => {
    const checked = checkDefinition(
      JSON.parse(JSON.stringify(STANDARD_REPORT_TEMPLATE_DEFINITION)),
    );

    expect(checked.ok).toBe(true);
    const definition = (checked as { definition: ReportTemplateDefinition })
      .definition;
    expect('commentsSayingNothing' in definition).toBe(false);
    expect(checksumOf(definition)).toBe(STANDARD_REPORT_TEMPLATE_CHECKSUM);
    expect('commentsSayingNothing' in STANDARD_REPORT_TEMPLATE_DEFINITION).toBe(
      false,
    );
  });

  it.each(['KEEP', 'LEAVE_OUT'])('passes %s', (value) => {
    const checked = checkDefinition(withSetting(value));

    expect(checked.ok).toBe(true);
    expect(
      (checked as { definition: ReportTemplateDefinition }).definition
        .commentsSayingNothing,
    ).toBe(value);
  });

  it.each([['keep'], ['REMOVE'], [null], [true], [['LEAVE_OUT']]])(
    'refuses %j at its path',
    (value) => {
      const checked = checkDefinition(withSetting(value));

      expect(checked.ok).toBe(false);
      expect(
        (checked as { problems: readonly { path: string }[] }).problems.map(
          ({ path }) => path,
        ),
      ).toEqual(['commentsSayingNothing']);
    },
  );

  it('uses the option LEAVE_OUT_SAYING_NOTHING only when leaving out', () => {
    const leaving = checkDefinition(withSetting('LEAVE_OUT'));
    const keeping = checkDefinition(withSetting('KEEP'));

    expect(RBL_OPTIONS).toContain('LEAVE_OUT_SAYING_NOTHING');
    expect(
      optionsUsedBy(
        (leaving as { definition: ReportTemplateDefinition }).definition,
      ),
    ).toContain('LEAVE_OUT_SAYING_NOTHING');
    expect(
      optionsUsedBy(
        (keeping as { definition: ReportTemplateDefinition }).definition,
      ),
    ).not.toContain('LEAVE_OUT_SAYING_NOTHING');
  });

  it('refuses LEAVE_OUT by name where the option is not agreed, and passes KEEP', () => {
    const leaving = checkDefinition(withSetting('LEAVE_OUT'), {
      agreedOptions: [...STANDARD_ONLY],
    });

    expect(leaving).toEqual({
      ok: false,
      problems: [
        {
          path: 'commentsSayingNothing',
          message: expect.stringContaining('LEAVE_OUT_SAYING_NOTHING'),
        },
      ],
    });
    expect(
      checkDefinition(withSetting('KEEP'), {
        agreedOptions: [...STANDARD_ONLY],
      }).ok,
    ).toBe(true);
  });
});
