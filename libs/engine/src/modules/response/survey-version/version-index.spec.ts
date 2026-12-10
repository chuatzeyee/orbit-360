import { indexOf } from './version-index';
import {
  OPTIONS,
  QUESTIONS,
  SECTIONS,
  VERSION_FIXTURE,
} from './version.fixture';

describe('the index of a survey version', () => {
  const index = indexOf(VERSION_FIXTURE);

  it('holds every section, question and option under the identifier the version gives it, with its values exactly as written', () => {
    expect(index.sections.map((section) => section.id)).toEqual([
      SECTIONS.leading,
      SECTIONS.working,
    ]);
    expect([...index.questions.keys()]).toEqual(Object.values(QUESTIONS));

    const numeric = index.questions.get(QUESTIONS.numeric)?.question;
    const single = index.questions.get(QUESTIONS.single)?.question;

    expect(VERSION_FIXTURE.displayMode).toBe('ALL_AT_ONCE');
    expect(numeric).toMatchObject({ type: 'RATING', ratingDisplay: 'NUMERIC' });
    expect(single).toMatchObject({
      type: 'MCQ',
      options: [{ id: OPTIONS.a }, { id: OPTIONS.b }, { id: OPTIONS.c }],
    });
    // The question is the version's own object: nothing was copied or changed.
    expect(numeric).toBe(VERSION_FIXTURE.sections[0].questions[1]);
  });

  it('gives each question the section it is in', () => {
    expect(index.questions.get(QUESTIONS.slider)?.sectionId).toBe(
      SECTIONS.leading,
    );
    expect(index.questions.get(QUESTIONS.comment)?.sectionId).toBe(
      SECTIONS.working,
    );
  });

  it('lists the required questions in published order', () => {
    expect(index.required.map((question) => question.id)).toEqual([
      QUESTIONS.stars,
      QUESTIONS.comment,
    ]);
  });

  it('holds no question for an identifier that is not in the version', () => {
    expect(index.questions.get(OPTIONS.a)).toBeUndefined();
  });
});
