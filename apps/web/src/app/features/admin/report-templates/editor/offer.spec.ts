import { RBL_AGREED_OPTIONS } from '@orbit360/contract';
import {
  BANDED_DEFINITION,
  STANDARD_DEFINITION,
} from '../testing/templates.testing';
import { addableKinds, isOffered, offeredChoices } from './offer';

describe('what the editor offers (only agreed and built options)', () => {
  it('offers every agreed option the engine applies, and nothing that is not agreed', () => {
    for (const option of RBL_AGREED_OPTIONS) {
      expect(isOffered(option)).toBe(true);
    }
    for (const option of [
      'GROUP_WEIGHTED',
      'OTHERS_GROUPS_CHOSEN',
      'QUESTION_WEIGHTS',
      'COMPETENCY_MEAN',
      'REVERSED_QUESTIONS',
      'NOT_APPLICABLE',
      'PERCENT_OF_RANGE',
      'GAP_SETTINGS',
      'COMMENT_MINIMUM',
    ] as const) {
      expect(isOffered(option)).toBe(false);
    }
  });

  it('offers pooled and equal weight for combining groups, never weighted', () => {
    expect(offeredChoices('combineGroups')).toEqual(['POOLED', 'GROUP_EQUAL']);
    expect(offeredChoices('withinCompetency')).toEqual([
      'POOLED',
      'QUESTION_MEAN',
    ]);
    expect(offeredChoices('overall')).toEqual(['SAME_AS_COMPETENCY']);
    expect(offeredChoices('figures')).toEqual(['NATIVE']);
  });

  it('never offers the head, who responded or the account of anonymity, nor the overall block not built', () => {
    const kinds = addableKinds(STANDARD_DEFINITION);

    expect(kinds).not.toContain('HEAD');
    expect(kinds).not.toContain('WHO_RESPONDED');
    expect(kinds).not.toContain('ANONYMITY_ACCOUNT');
    expect(kinds).not.toContain('OVERALL');
  });

  it('offers a kind that may be added once only while it is absent, and repeatable kinds always', () => {
    const kinds = addableKinds(STANDARD_DEFINITION);

    expect(kinds).toContain('STRENGTHS_AND_AREAS');
    expect(kinds).toContain('SELF_AND_OTHERS');
    expect(kinds).toContain('TEXT');
    expect(kinds).toContain('COMMENTS');
    expect(kinds).not.toContain('SUMMARY');
    expect(kinds).not.toContain('SPREAD');
  });

  it('offers the band legend only once the template has a band scheme', () => {
    expect(addableKinds(STANDARD_DEFINITION)).not.toContain('BAND_LEGEND');
    expect(addableKinds(BANDED_DEFINITION)).toContain('BAND_LEGEND');
  });
});
