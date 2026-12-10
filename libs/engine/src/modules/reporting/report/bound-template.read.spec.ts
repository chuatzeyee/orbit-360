import type { ReportDesign } from '@orbit360/contract';
import { BLANK_REPORT_DESIGN } from '../../report-design/defaults/blank-design';
import { STARTING_DESIGNS_BY_NAME } from '../../report-design/defaults/starting-designs';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';
import {
  STANDARD_BOUND_TEMPLATE,
  boundTemplateFrom,
  boundTemplateRead,
} from './bound-template';

const IDENTITY = {
  templateId: 'template' as never,
  templateVersionId: 'version' as never,
  name: 'Our design',
  versionNumber: 3,
  isStandard: false,
};

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('a stored definition, checked again when it is read', () => {
  it.each(Object.entries(STARTING_DESIGNS_BY_NAME))(
    'is the template a report is built with where it passes: %s',
    (_name, design) => {
      const read = boundTemplateRead(plain(design), IDENTITY);
      expect(read).toEqual(boundTemplateFrom(plain(design), IDENTITY));
      expect(read.applied.inPlaceOf).toBeUndefined();
    },
  );

  it('passes a version 1 definition as it is', () => {
    const stored = plain(STANDARD_REPORT_TEMPLATE_DEFINITION);
    expect(boundTemplateRead(stored, IDENTITY)).toEqual(
      boundTemplateFrom(stored, IDENTITY),
    );
  });

  it.each([
    [
      'a calculation nobody defined',
      (design: ReportDesign) => {
        const changed = plain(design) as unknown as {
          pages: { blocks: { query?: { calculation: string } }[] }[];
        };
        const block = changed.pages
          .flatMap(({ blocks }) => blocks)
          .find(({ query }) => query !== undefined);
        if (block?.query) block.query.calculation = 'MEAN_OF_ONE_RATER';
        return changed;
      },
    ],
    [
      'a minimum under the product’s own',
      (design: ReportDesign) => ({
        ...plain(design),
        data: { ...plain(design.data), minimums: { figures: 1, comments: 1 } },
      }),
    ],
    [
      'a field nobody defined',
      (design: ReportDesign) => ({
        ...plain(design),
        showWithheld: true,
      }),
    ],
    ['what is not a definition at all', () => 'DROP TABLE'],
    ['nothing', () => null],
  ])(
    'gives way to the standard template where it holds %s, and says in place of what',
    (_what, broken) => {
      const read = boundTemplateRead(
        broken(STARTING_DESIGNS_BY_NAME.REEL),
        IDENTITY,
      );
      expect(read.definition).toBe(STANDARD_BOUND_TEMPLATE.definition);
      expect(read.design).toBe(STANDARD_BOUND_TEMPLATE.design);
      expect(read.designed).toBe(false);
      expect(read.applied).toEqual({
        ...STANDARD_BOUND_TEMPLATE.applied,
        inPlaceOf: { name: 'Our design', versionNumber: 3 },
      });
    },
  );

  it('never reads a design’s own minimum from one that does not pass', () => {
    const broken = {
      ...plain(BLANK_REPORT_DESIGN),
      data: {
        ...plain(BLANK_REPORT_DESIGN.data),
        minimums: { figures: 0, comments: 0 },
      },
    };
    const read = boundTemplateRead(broken, IDENTITY);
    expect(read.definition.minimums).toEqual(
      STANDARD_REPORT_TEMPLATE_DEFINITION.minimums,
    );
  });
});
