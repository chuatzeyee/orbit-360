import { checkDraft } from '../survey/definition/draft-rules';
import { QUESTIONNAIRE_IMPORT_SCHEMA } from './import';
import { questionnaireNotes } from './questionnaire-notes';
import { STARTERS, STARTER_KEYS, STARTER_NAMES, starterDraft } from './starters';

describe('the starter questionnaires', () => {
  it.each(STARTER_KEYS)('%s passes the import shape and the draft rules', (key) => {
    expect(QUESTIONNAIRE_IMPORT_SCHEMA.safeParse(STARTERS[key]).success).toBe(
      true,
    );
    expect(checkDraft(starterDraft(key)).fields).toEqual([]);
    expect(starterDraft(key).title).toBe(STARTER_NAMES[key]);
  });

  it.each(STARTER_KEYS)("%s passes Orbit's own questionnaire check with no note", (key) => {
    expect(questionnaireNotes(starterDraft(key))).toEqual([]);
  });

  it('have the questions the plan lists', () => {
    const counts = STARTER_KEYS.map((key) =>
      starterDraft(key).sections.flatMap(({ questions }) => questions),
    ).map((questions) => [
      questions.filter(({ type }) => type === 'RATING').length,
      questions.filter(({ type }) => type === 'TEXT').length,
    ]);
    expect(counts).toEqual([
      [12, 2],
      [15, 2],
      [6, 2],
    ]);
  });

  it('use no pronoun for the person in a rating, so the words serve a self review', () => {
    for (const key of STARTER_KEYS) {
      for (const { questions } of starterDraft(key).sections) {
        for (const question of questions) {
          if (question.type === 'RATING') {
            expect(question.text).not.toMatch(
              /\b(?:he|she|his|her|him|this person)\b/i,
            );
            expect(question.scale).toMatchObject({
              min: 1,
              max: 5,
              minLabel: 'Rarely',
              maxLabel: 'Almost always',
            });
          }
        }
      }
    }
  });
});
