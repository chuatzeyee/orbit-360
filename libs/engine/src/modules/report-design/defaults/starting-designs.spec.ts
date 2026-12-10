import {
  REEL_REPORT_TEMPLATE_ID,
  REEL_REPORT_TEMPLATE_VERSION_ID,
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  STARTING_DESIGNS,
} from '@orbit360/contract';
import {
  canonicalJsonOf,
  checksumOfJson,
} from '../../report-template/definition/canonical';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';
import { checkDesign } from '../check/check-design';
import { designPublicationProblems } from '../check/design-completeness';
import { designFromV1 } from '../migrate/from-v1';
import { dataOf } from '../migrate/layout-definition';
import { BLANK_REPORT_DESIGN } from './blank-design';
import {
  REEL_REPORT_DESIGN,
  REEL_REPORT_DESIGN_CANONICAL,
  REEL_REPORT_DESIGN_CHECKSUM,
} from './reel-design';
import { STANDARD_REPORT_DESIGN } from './standard-design';
import { STARTING_DESIGNS_BY_NAME, startingDesignOf } from './starting-designs';
import { ORBIT_THEME } from './theme-presets';

/**
 * Written out here and nowhere else. The reel's definition, checksum and
 * identifiers never change once seeded: a correction to it is a new
 * template. If this fails, the edit to reel-design.ts is the mistake, not
 * this digest; whatever seeds the reel holds the same value.
 */
const WRITTEN_OUT_CHECKSUM =
  '837eaad1f3f33325144e778ed2e48c62bedb0eef954ad8214d5bb692cbd8969f';
const WRITTEN_OUT_BYTES = 12250;

describe('the reel as a design', () => {
  it('has the checksum and the size written out here', () => {
    expect(REEL_REPORT_DESIGN_CHECKSUM).toBe(WRITTEN_OUT_CHECKSUM);
    expect(new TextEncoder().encode(REEL_REPORT_DESIGN_CANONICAL)).toHaveLength(
      WRITTEN_OUT_BYTES,
    );
    expect(WRITTEN_OUT_BYTES).toBeLessThan(200 * 1024);
  });

  it('is stored as its canonical text, which reads back as itself', () => {
    expect(REEL_REPORT_DESIGN_CANONICAL).toBe(
      canonicalJsonOf(REEL_REPORT_DESIGN),
    );
    const back: unknown = JSON.parse(REEL_REPORT_DESIGN_CANONICAL);
    expect(back).toEqual(REEL_REPORT_DESIGN);
    expect(checksumOfJson(back)).toBe(WRITTEN_OUT_CHECKSUM);
    expect(checkDesign(back)).toMatchObject({ ok: true });
  });

  it('has identifiers of its own beside the standard’s', () => {
    expect(
      new Set([
        REEL_REPORT_TEMPLATE_ID,
        REEL_REPORT_TEMPLATE_VERSION_ID,
        STANDARD_REPORT_TEMPLATE_ID,
        STANDARD_REPORT_TEMPLATE_VERSION_ID,
      ]).size,
    ).toBe(4);
  });

  it('has the seven pages of the reel, by the keys its addresses have', () => {
    expect(
      REEL_REPORT_DESIGN.pages.map(
        ({ id, chapter, repeat, showWhen }) =>
          `${id} | ${chapter} | ${repeat?.over ?? ''} ${repeat?.whenNone ?? ''} | ${showWhen}`,
      ),
    ).toEqual([
      'cover | Start |   | ALWAYS',
      'how-to-read | Start |   | ALWAYS',
      'overall | The picture |   | HAS_RATINGS',
      'section | By section | SECTION SKIP | ALWAYS',
      'standouts | Standouts |   | HAS_RATINGS',
      'comments | In their words | QUESTION_WITH_COMMENTS ONE_PAGE_SAYING_SO | HAS_COMMENTS',
      'closing |  |   | ALWAYS',
    ]);
  });

  it('carries the standard template’s data settings, unchanged', () => {
    expect(REEL_REPORT_DESIGN.data).toEqual(
      dataOf(STANDARD_REPORT_TEMPLATE_DEFINITION),
    );
    expect(REEL_REPORT_DESIGN.theme).toEqual(ORBIT_THEME);
  });

  it('holds the account of anonymity and stops on its last page', () => {
    const kinds = REEL_REPORT_DESIGN.pages.flatMap(({ blocks }) =>
      blocks.map((block) =>
        block.kind === 'ANONYMITY' ? `ANONYMITY ${block.variant}` : block.kind,
      ),
    );
    expect(kinds).toContain('ANONYMITY ACCOUNT');
    expect(REEL_REPORT_DESIGN.pages.map(({ auto }) => auto)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
  });

  it('cannot be changed', () => {
    expect(Object.isFrozen(REEL_REPORT_DESIGN)).toBe(true);
    expect(Object.isFrozen(REEL_REPORT_DESIGN.pages[0].blocks[0].motion)).toBe(
      true,
    );
  });
});

describe('the designs a new template may start from', () => {
  it('are one for each name the contract lists', () => {
    expect(Object.keys(STARTING_DESIGNS_BY_NAME)).toEqual([
      ...STARTING_DESIGNS,
    ]);
    expect(startingDesignOf('REEL')).toBe(REEL_REPORT_DESIGN);
    expect(startingDesignOf('STANDARD')).toBe(STANDARD_REPORT_DESIGN);
    expect(startingDesignOf('BLANK')).toBe(BLANK_REPORT_DESIGN);
  });

  it.each(Object.entries(STARTING_DESIGNS_BY_NAME))(
    '%s passes the schema and can be published as it is',
    (_name, design) => {
      expect(checkDesign(JSON.parse(JSON.stringify(design)))).toMatchObject({
        ok: true,
      });
      expect(designPublicationProblems(design, 'GENERAL', null)).toEqual([]);
      expect(Object.isFrozen(design)).toBe(true);
    },
  );

  it('the standard design is the standard template read as a design', () => {
    expect(STANDARD_REPORT_DESIGN).toEqual(
      designFromV1(STANDARD_REPORT_TEMPLATE_DEFINITION),
    );
    expect(
      STANDARD_REPORT_DESIGN.pages.map(({ id, name }) => `${id} ${name}`),
    ).toEqual([
      'p1 Summary',
      'p2 Figures',
      'p3 Questions',
      'p4 Comments',
      'p5 Anonymity',
    ]);
  });

  it('the blank design is a title and the account of anonymity', () => {
    expect(
      BLANK_REPORT_DESIGN.pages.map(({ id, blocks }) => [
        id,
        blocks.map(({ kind }) => kind),
      ]),
    ).toEqual([
      ['first', ['HEADING']],
      ['anonymity', ['HEADING', 'ANONYMITY']],
    ]);
    expect(BLANK_REPORT_DESIGN.data.copyrightLine).toBeNull();
  });
});
