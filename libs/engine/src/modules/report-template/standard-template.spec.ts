import { RBL_AGREED_OPTIONS, type ReportBlock } from '@orbit360/contract';
import { canonicalOf, checksumOf } from './definition/canonical';
import {
  STANDARD_REPORT_TEMPLATE_CANONICAL,
  STANDARD_REPORT_TEMPLATE_CHECKSUM,
  STANDARD_REPORT_TEMPLATE_DEFINITION as STANDARD,
} from './standard-template';

/**
 * Written out here and nowhere else. The standard template's definition,
 * checksum and identifier never change: a correction to it is a new
 * template. If this fails, the edit to standard-template.ts is the mistake,
 * not this digest; the migration that inserted the version holds the same
 * value, and start-up refuses a database whose stored checksum differs.
 */
const WRITTEN_OUT_CHECKSUM =
  'b010fc9a4e171b0f3163e9c6193548bb23be94f9144224b33d9d71ce86300cc7';

const titleOf = (block: ReportBlock): string | null =>
  'title' in block ? block.title : null;
const besideOf = (block: ReportBlock): boolean | null =>
  'beside' in block ? block.beside : null;

describe('the standard template as code', () => {
  it('its blocks are in the order today’s report is drawn, with today’s headings', () => {
    expect(
      STANDARD.blocks.map((block) => [
        block.kind,
        titleOf(block),
        besideOf(block),
      ]),
    ).toEqual([
      ['HEAD', null, null],
      ['SUMMARY', 'Summary', false],
      ['WITHHELD_NOTICE', null, false],
      ['HIGHLIGHTS', 'Highlights', true],
      ['WHO_RESPONDED', 'Who responded', false],
      ['BY_COMPETENCY', 'By category', false],
      ['BY_RATER_GROUP', 'By rater group', true],
      ['SPREAD', 'Spread of ratings', false],
      ['QUESTION_BY_QUESTION', 'Question by question', false],
      ['COMMENTS', 'Comments', false],
      ['ANONYMITY_ACCOUNT', 'How anonymity works in this report', false],
    ]);
  });

  it('each block holds the standard’s settings: competencies as defined, figures by group, every question without distributions, every comment', () => {
    expect(STANDARD.blocks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'WHO_RESPONDED',
          commentCounts: false,
          commentLabel: null,
        }),
        expect.objectContaining({ kind: 'BY_COMPETENCY', order: 'AS_DEFINED' }),
        expect.objectContaining({
          kind: 'BY_RATER_GROUP',
          level: 'COMPETENCIES',
          mapKeys: null,
          showing: 'FIGURES',
          bandSchemeKey: null,
        }),
        expect.objectContaining({
          kind: 'QUESTION_BY_QUESTION',
          filter: {
            sectionIds: null,
            categories: null,
            questionTypes: null,
            competencyQuestionsByMap: false,
          },
          showDistributions: false,
          showOthersFigure: true,
          showBand: false,
          showGroupFigures: true,
          bandSchemeKey: null,
        }),
        expect.objectContaining({
          kind: 'COMMENTS',
          questionIds: null,
          groups: null,
        }),
      ]),
    );
  });

  it('its scoring is today’s: manager, peers and direct reports pooled, the categories, overall by the same roll-up, nothing reversed or set aside', () => {
    expect(STANDARD.schemaVersion).toBe(1);
    expect(STANDARD.scoring).toEqual({
      othersGroups: ['MANAGER', 'PEER', 'DIRECT_REPORT'],
      combineGroups: 'POOLED',
      groupWeights: null,
      competencies: null,
      withinCompetency: 'POOLED',
      overall: 'SAME_AS_COMPETENCY',
      reversedQuestionIds: [],
      notApplicable: [],
    });
  });

  it('one decimal place, the scale’s own values, gap 1.0 with today’s words, no bands, maps, labels, short labels, parts or minimums', () => {
    expect(STANDARD.display).toEqual({ decimalPlaces: 1, figures: 'NATIVE' });
    expect(STANDARD.gap).toEqual({
      threshold: 1,
      selfAboveWords: 'Others rate it lower.',
      selfBelowWords: 'Others rate it higher.',
    });
    expect(STANDARD.minimums).toEqual({ figures: null, comments: null });
    expect(STANDARD.bandSets).toEqual([]);
    expect(STANDARD.bandSchemes).toEqual([]);
    expect(STANDARD.maps).toBeNull();
    expect(STANDARD.labels).toBeNull();
    expect(STANDARD.shortLabels).toEqual([]);
    expect(STANDARD.parts).toEqual([]);
  });

  it('uses only options already agreed, so nothing more need be switched on to keep it', () => {
    const used = [
      STANDARD.scoring.combineGroups,
      STANDARD.scoring.withinCompetency,
      STANDARD.scoring.overall,
      STANDARD.display.figures,
    ];
    expect(
      used.filter((option) => !RBL_AGREED_OPTIONS.includes(option)),
    ).toEqual([]);
  });

  it('names no question and no section, as a general template must', () => {
    const named = (value: unknown): string[] =>
      typeof value === 'object' && value !== null
        ? Object.entries(value).flatMap(([key, inner]) =>
            /^(questionIds?|sectionIds|reversedQuestionIds|shortLabels|notApplicable)$/.test(
              key,
            ) &&
            inner !== null &&
            !(Array.isArray(inner) && inner.length === 0)
              ? [key]
              : named(inner),
          )
        : [];
    expect(named(STANDARD)).toEqual([]);
    expect(STANDARD.scoring.competencies).toBeNull();
  });

  it('says nothing of a score, a grade or a rank', () => {
    expect(JSON.stringify(STANDARD)).not.toMatch(/score|grade|rank/i);
  });

  it('cannot be changed in place: it is frozen at every depth', () => {
    const everyObject = (value: unknown): unknown[] =>
      typeof value === 'object' && value !== null
        ? [value, ...Object.values(value).flatMap(everyObject)]
        : [];
    const objects = everyObject(STANDARD);
    expect(objects.length).toBeGreaterThan(20);
    expect(objects.filter((object) => !Object.isFrozen(object))).toEqual([]);
  });

  it('its canonical form and checksum are the ones exported for the migration', () => {
    expect(STANDARD_REPORT_TEMPLATE_CANONICAL).toBe(canonicalOf(STANDARD));
    expect(STANDARD_REPORT_TEMPLATE_CHECKSUM).toBe(checksumOf(STANDARD));
  });

  it('its checksum is the one written out, so an edit to the definition fails here', () => {
    expect(STANDARD_REPORT_TEMPLATE_CHECKSUM).toBe(WRITTEN_OUT_CHECKSUM);
  });
});
