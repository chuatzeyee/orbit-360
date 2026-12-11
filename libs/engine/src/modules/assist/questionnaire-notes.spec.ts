import { draftOfImport } from './import';
import {
  QUESTION_WORDS_MOST,
  questionnaireNotes,
  type QuestionNoteCode,
} from './questionnaire-notes';

const codesOf = (
  text: string,
  kind: 'RATING' | 'TEXT' = 'RATING',
): QuestionNoteCode[] =>
  questionnaireNotes(
    draftOfImport({
      title: 'A questionnaire',
      sections: [
        {
          name: 'One',
          questions: [
            { kind, title: 'A question', text, category: 'One' },
            { kind: 'TEXT', title: 'Words', text: 'One thing to keep', category: 'One' },
          ],
        },
      ],
    }),
  ).map(({ code }) => code);

describe('the questionnaire check', () => {
  it.each([
    ['Listens and gives clear direction', 'TWO_IN_ONE'],
    ['Plans or delegates well', 'TWO_IN_ONE'],
    ['Handles input/output well', 'TWO_IN_ONE'],
    ['Do you agree that the updates are useful', 'LEADING'],
    ['Obviously, communicates well', 'LEADING'],
    ['Always meets a deadline', 'ABSOLUTE'],
    ['Delivers every time', 'ABSOLUTE'],
    ['Does not interrupt', 'NEGATIVE'],
    ["Doesn't miss a deadline", 'NEGATIVE'],
  ] as const)('%s gives %s', (text, code) => {
    expect(codesOf(text)).toContain(code);
  });

  it.each([
    'Weighs the pros and cons before deciding',
    'Follows health and safety rules',
    'Holds a regular one-to-one',
    'Communicates clearly',
    'Notices when someone has too much work',
    'Explains the reason behind a decision',
  ])('%s gives no note', (text) => {
    expect(codesOf(text)).toEqual([]);
  });

  it('calls a question long above the limit and not at it', () => {
    const words = (count: number) =>
      Array.from({ length: count }, () => 'word').join(' ');
    expect(codesOf(words(QUESTION_WORDS_MOST))).toEqual([]);
    expect(codesOf(words(QUESTION_WORDS_MOST + 1))).toEqual(['LONG']);
    expect(codesOf(words(QUESTION_WORDS_MOST + 1), 'TEXT')).toEqual(['LONG']);
  });

  it('notes a text question that asks for a name, and does not hold a text question to the rating rules', () => {
    expect(codesOf('Who helps this person most?', 'TEXT')).toEqual([
      'ASKS_FOR_NAME',
    ]);
    expect(codesOf('What could this person start or stop doing?', 'TEXT')).toEqual(
      [],
    );
  });

  it('notes a questionnaire with no comment question, and says where each other note is', () => {
    const notes = questionnaireNotes(
      draftOfImport({
        title: 'A questionnaire',
        sections: [
          {
            name: 'One',
            questions: [
              { kind: 'RATING', title: 'A', text: 'Plans ahead', category: 'One' },
              { kind: 'RATING', title: 'B', text: 'Never late', category: 'One' },
            ],
          },
        ],
      }),
    );
    expect(notes.map(({ code, at }) => [code, at])).toEqual([
      ['ABSOLUTE', { section: 0, question: 1 }],
      ['NEGATIVE', { section: 0, question: 1 }],
      ['NO_COMMENT_QUESTION', null],
    ]);
    expect(questionnaireNotes({ sections: [] })).toEqual([]);
  });
});
