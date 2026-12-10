import type { QuestionId, SectionId } from '@orbit360/contract';
import {
  aChoice,
  aDefinition,
  aRating,
  aSection,
  aText,
  anId,
} from '../testing/survey.testing';
import {
  addQuestion,
  addSection,
  changeQuestion,
  changeSection,
  setDetails,
} from './draft-edits';
import { type SurveyDraft, emptyDraft, fromDefinition } from './draft-model';
import { problemsOf } from './draft-rules';
import { publishingChecksOf, summaryOf } from './review-summary';

const checks = (draft: SurveyDraft) =>
  publishingChecksOf(draft, problemsOf(draft));

describe('the review summary', () => {
  it('counts the sections, the questions and the required questions, and gives the display mode', () => {
    expect(summaryOf(fromDefinition(aDefinition()))).toMatchObject({
      sectionCount: 2,
      questionCount: 3,
      requiredCount: 2,
      displayMode: 'SEQUENTIAL',
    });
  });

  it('lists each category with the number of its questions, in the order first used', () => {
    expect(summaryOf(fromDefinition(aDefinition())).categories).toEqual([
      { name: 'Communication', count: 1 },
      { name: 'Teamwork', count: 1 },
      { name: 'In your words', count: 1 },
    ]);
  });

  it('counts spellings that differ only in letter case or surrounding spaces as one category, in the spelling first used', () => {
    const draft = fromDefinition(
      aDefinition({
        sections: [
          aSection(1, {
            questions: [
              aRating(101, { category: 'Communication' }),
              aChoice(102, { category: 'communication ' }),
              aText(103, { category: ' COMMUNICATION' }),
              aRating(104, { category: 'Teamwork' }),
            ],
          }),
        ],
      }),
    );

    expect(summaryOf(draft).categories).toEqual([
      { name: 'Communication', count: 3 },
      { name: 'Teamwork', count: 1 },
    ]);
  });

  it('leaves a question that has no category yet out of the categories', () => {
    const draft = addQuestion(
      anId<SectionId>(1),
      'new-q',
    )(fromDefinition(aDefinition()));

    expect(
      summaryOf(draft).categories.map((category) => category.name),
    ).toEqual(['Communication', 'Teamwork', 'In your words']);
    expect(summaryOf(draft).questionCount).toBe(4);
  });
});

describe('the publishing checks of the rule, each with its result in words', () => {
  it('a complete draft meets all three', () => {
    expect(checks(fromDefinition(aDefinition()))).toEqual([
      {
        met: true,
        words: 'Every item is valid',
        step: 'details',
      },
      {
        met: true,
        words: 'At least one section',
        step: 'sections',
      },
      {
        met: true,
        words: 'Every section has a question',
        step: 'questions',
      },
    ]);
  });

  it('a draft with no section does not meet the second', () => {
    const [valid, hasSection, everySection] = checks(
      setDetails({ title: 'Team 360' })(emptyDraft()),
    );

    expect(valid.met).toBe(true);
    expect(hasSection).toEqual({
      met: false,
      words: 'No sections yet',
      step: 'sections',
    });
    expect(everySection.met).toBe(true);
  });

  it('a section with no question does not meet the third, which says how many', () => {
    const one = changeSection('s-1', { name: 'Leading' })(
      addSection('s-1')(fromDefinition(aDefinition())),
    );
    const two = changeSection('s-2', { name: 'Deciding' })(
      addSection('s-2')(one),
    );

    expect(checks(one)[2]).toEqual({
      met: false,
      words: '1 section has no questions',
      step: 'questions',
    });
    expect(checks(two)[2]).toEqual({
      met: false,
      words: '2 sections have no questions',
      step: 'questions',
    });
  });

  it('an item that breaks a rule does not meet the first, which says how many and leads to the first step concerned', () => {
    const draft = changeQuestion(anId<QuestionId>(101), {
      title: '',
      category: '',
    })(fromDefinition(aDefinition()));

    expect(checks(draft)[0]).toEqual({
      met: false,
      words: '2 problems to fix',
      step: 'questions',
    });
    expect(checks(setDetails({ title: '' })(draft))[0]).toEqual({
      met: false,
      words: '3 problems to fix',
      step: 'details',
    });
  });
});
