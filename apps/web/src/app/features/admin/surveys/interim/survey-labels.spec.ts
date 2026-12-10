import { QUESTION_TYPES, RATING_DISPLAYS, SURVEY_DISPLAY_MODES, SURVEY_STATUSES } from '@orbit360/contract';
import {
  DISPLAY_MODE_LABEL,
  DRAFT_IN_PROGRESS,
  QUESTION_TYPE_LABEL,
  RATING_DISPLAY_LABEL,
  SURVEY_STATUS,
} from './survey-labels';

describe('the labels of survey authoring', () => {
  it('names the two display modes in the words of the accepted design', () => {
    expect(DISPLAY_MODE_LABEL).toEqual({ SEQUENTIAL: 'One section at a time', ALL_AT_ONCE: 'All on one page' });
  });

  it('names the three rating displays', () => {
    expect(RATING_DISPLAY_LABEL).toEqual({ STARS: 'Stars', NUMERIC: 'Numbered buttons', SLIDER: 'Slider' });
  });

  it('gives every state a shape, a pill and a word: Draft, Published, Archived', () => {
    expect(SURVEY_STATUS).toEqual({
      DRAFT: { shape: 'hollow', kind: 'draft', word: 'Draft' },
      PUBLISHED: { shape: 'filled', kind: 'published', word: 'Published' },
      ARCHIVED: { shape: 'plain', kind: 'archived', word: 'Archived' },
    });
    expect(DRAFT_IN_PROGRESS).toBe('Draft in progress');
  });

  it('holds a label for every value of the four enumerations, and for none besides', () => {
    expect(Object.keys(SURVEY_STATUS)).toEqual([...SURVEY_STATUSES]);
    expect(Object.keys(DISPLAY_MODE_LABEL)).toEqual([...SURVEY_DISPLAY_MODES]);
    expect(Object.keys(QUESTION_TYPE_LABEL)).toEqual([...QUESTION_TYPES]);
    expect(Object.keys(RATING_DISPLAY_LABEL)).toEqual([...RATING_DISPLAYS]);
  });
});
