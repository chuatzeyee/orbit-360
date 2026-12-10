import type {
  IsoDateTime,
  ReportTemplateId,
  ReportTemplateVersionId,
  ReportTemplateVersionSummary,
  SurveyId,
} from '@orbit360/contract';
import {
  STANDARD_SUMMARY,
  SURVEY_ID,
  aDetail,
  aSummary,
} from '../../../report-templates/testing/templates.testing';
import {
  offeredTemplates,
  offeredVersions,
  versionWords,
} from './binding-offer';

function aVersion(
  versionNumber: number,
  onOffer = true,
): ReportTemplateVersionSummary {
  return {
    id: `v-${versionNumber}` as ReportTemplateVersionId,
    versionNumber,
    publishedAt: '2026-12-01T03:00:00.000Z' as IsoDateTime,
    publishedBy: null,
    onOffer,
    contentChecksum: 'a'.repeat(64),
  };
}

describe('offeredTemplates', () => {
  const published = aSummary({
    id: 't-2' as ReportTemplateId,
    name: 'Team 360 report',
    state: 'PUBLISHED',
    latestVersionNumber: 2,
  });

  it('offers the standard first, then published templates for the cycle’s survey by name', () => {
    const another = aSummary({
      id: 't-3' as ReportTemplateId,
      name: 'Board report',
      state: 'PUBLISHED',
      latestVersionNumber: 1,
    });

    expect(
      offeredTemplates([published, another, STANDARD_SUMMARY], SURVEY_ID).map(
        (t) => t.name,
      ),
    ).toEqual(['Standard report', 'Board report', 'Team 360 report']);
  });

  it('the rule leaves out a template for another survey', () => {
    const elsewhere = aSummary({
      id: 't-4' as ReportTemplateId,
      survey: { id: 's-9' as SurveyId, title: 'Team climate' },
      state: 'PUBLISHED',
      latestVersionNumber: 1,
    });

    expect(offeredTemplates([elsewhere, STANDARD_SUMMARY], SURVEY_ID)).toEqual([
      STANDARD_SUMMARY,
    ]);
  });

  it('leaves out a template never published and an archived one', () => {
    const neverPublished = aSummary({ id: 't-5' as ReportTemplateId });
    const archived = aSummary({
      id: 't-6' as ReportTemplateId,
      state: 'ARCHIVED',
      latestVersionNumber: 1,
    });

    expect(offeredTemplates([neverPublished, archived], SURVEY_ID)).toEqual([]);
  });
});

describe('offeredVersions', () => {
  it('lists the versions on offer, newest first', () => {
    const detail = aDetail(undefined, {
      versions: [aVersion(1), aVersion(3), aVersion(2, false)],
    });

    expect(offeredVersions(detail).map((v) => v.versionNumber)).toEqual([3, 1]);
  });
});

describe('versionWords', () => {
  it('names a version by its number and the day it was published', () => {
    expect(versionWords(aVersion(2)).replace(/\s/g, ' ')).toBe(
      'Version 2, published 1 Dec 2026',
    );
  });
});
