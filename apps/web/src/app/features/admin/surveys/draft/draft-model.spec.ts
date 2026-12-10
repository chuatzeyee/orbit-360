import type { OptionId, QuestionId, SectionId } from '@orbit360/contract';
import {
  aChoice,
  aDefinition,
  aRating,
  aSection,
  anId,
} from '../testing/survey.testing';
import {
  addOption,
  addQuestion,
  addSection,
  changeOption,
  changeQuestion,
  changeSection,
  moveSection,
} from './draft-edits';
import {
  type SurveyDraft,
  emptyDraft,
  fromDefinition,
  newKey,
  toSaveRequest,
  withKeysOf,
} from './draft-model';

describe('the working copy', () => {
  describe('fromDefinition', () => {
    it('holds every field of the definition, and gives each item its identifier as its key', () => {
      const draft = fromDefinition(aDefinition());

      expect(draft.title).toBe('Year-end 360 survey');
      expect(draft.sections.map((section) => section.key)).toEqual([
        anId<SectionId>(1),
        anId<SectionId>(2),
      ]);
      expect(
        draft.sections[0].questions.map((question) => question.key),
      ).toEqual([anId<QuestionId>(101), anId<QuestionId>(102)]);
      const choice = draft.sections[0].questions[1];
      expect(
        choice.type === 'MCQ' && choice.options.map((option) => option.key),
      ).toEqual([
        anId<OptionId>(1021),
        anId<OptionId>(1022),
        anId<OptionId>(1023),
      ]);
    });
  });

  describe('toSaveRequest', () => {
    it('sends every field of a draft read from the server exactly as it was read, with the edit counter', () => {
      const definition = aDefinition();

      expect(toSaveRequest(fromDefinition(definition), 7)).toEqual({
        editCounter: 7,
        ...definition,
      });
    });

    it('never sends a key of the browser’s own', () => {
      const draft = addQuestion(
        anId<SectionId>(1),
        'new-q',
      )(addSection('new-s')(fromDefinition(aDefinition())));

      expect(JSON.stringify(toSaveRequest(draft, 7))).not.toContain('"key"');
      expect(JSON.stringify(toSaveRequest(draft, 7))).not.toContain('new-');
    });

    it('leaves `id` out for a new section, question and option, and keeps it for a stored one', () => {
      const stored = fromDefinition(aDefinition());
      const choiceKey = anId<QuestionId>(102);
      const draft = [
        addSection('new-s'),
        addQuestion(anId<SectionId>(1), 'new-q'),
        addOption(choiceKey, 'new-o'),
      ].reduce((copy, edit) => edit(copy), stored);

      const request = toSaveRequest(draft, 7);

      expect('id' in request.sections[2]).toBe(false);
      expect(request.sections[0].id).toBe(anId<SectionId>(1));
      expect('id' in request.sections[0].questions[2]).toBe(false);
      const choice = request.sections[0].questions[1];
      expect(
        choice.type === 'MCQ' && choice.options.map((option) => 'id' in option),
      ).toEqual([true, true, true, false]);
    });

    it('sends a question added to B, after B was moved above A, inside B', () => {
      const [a, b] = [anId<SectionId>(1), anId<SectionId>(2)];
      const moved = moveSection(b, -1)(fromDefinition(aDefinition()));
      const draft = changeQuestion('new-q', { title: 'Added to B' })(
        addQuestion(b, 'new-q')(moved),
      );

      const request = toSaveRequest(draft, 7);

      expect(request.sections.map((section) => section.id)).toEqual([b, a]);
      expect(
        request.sections[0].questions.map((question) => question.title),
      ).toEqual(['Question 201', 'Added to B']);
      expect(
        request.sections[1].questions.map((question) => question.title),
      ).toEqual(['Question 101', 'Question 102']);
    });

    it('removes surrounding spaces from every text, and sends an optional text of spaces as null', () => {
      const stored = fromDefinition(
        aDefinition({
          sections: [
            aSection(1, {
              description: '   ',
              questions: [aRating(101), aChoice(102)],
            }),
          ],
        }),
      );
      const draft = [
        changeSection(anId<SectionId>(1), { name: '  Working together ' }),
        changeQuestion(anId<QuestionId>(101), {
          title: ' Listens ',
          selfText: '  ',
          category: ' Communication ',
        }),
        changeOption(anId<OptionId>(1021), ' Rarely  '),
      ].reduce<SurveyDraft>((copy, edit) => edit(copy), {
        ...stored,
        title: '  Team 360 ',
        description: ' ',
      });

      const request = toSaveRequest(draft, 1);

      expect(request.title).toBe('Team 360');
      expect(request.description).toBeNull();
      expect(request.sections[0].name).toBe('Working together');
      expect(request.sections[0].description).toBeNull();
      expect(request.sections[0].questions[0]).toMatchObject({
        title: 'Listens',
        selfText: null,
        category: 'Communication',
      });
      const choice = request.sections[0].questions[1];
      expect(choice.type === 'MCQ' && choice.options[0].text).toBe('Rarely');
    });

    it('sends a text question with no scale and no options, and a rating question with no options', () => {
      const [rating, , text] = toSaveRequest(
        fromDefinition(aDefinition()),
        7,
      ).sections.flatMap((section) => section.questions);

      expect(Object.keys(text).sort()).toEqual([
        'category',
        'id',
        'isRequired',
        'selfText',
        'text',
        'title',
        'type',
      ]);
      expect('options' in rating).toBe(false);
    });
  });

  describe('withKeysOf', () => {
    it('gives each answered item the key of the item sent at its place, so that selection and focus stay put', () => {
      const sent = addQuestion(
        'new-s',
        'new-q',
      )(addSection('new-s')(fromDefinition(aDefinition())));
      const answered = fromDefinition(
        aDefinition({
          sections: [
            ...aDefinition().sections,
            aSection(3, { name: 'Added', questions: [aRating(301)] }),
          ],
        }),
      );

      const kept = withKeysOf(sent, answered);

      expect(kept.sections[2].key).toBe('new-s');
      expect(kept.sections[2].id).toBe(anId<SectionId>(3));
      expect(kept.sections[2].questions[0].key).toBe('new-q');
      expect(kept.sections[2].questions[0].id).toBe(anId<QuestionId>(301));
      expect(kept.sections[0].key).toBe(anId<SectionId>(1));
    });

    it('keeps the keys of new options too', () => {
      const choiceKey = anId<QuestionId>(102);
      const sent = addOption(choiceKey, 'new-o')(fromDefinition(aDefinition()));
      const stored = aChoice(102);
      const answered = fromDefinition(
        aDefinition({
          sections: [
            aSection(1, {
              questions: [
                aRating(101),
                {
                  ...stored,
                  options: [
                    ...stored.options,
                    { id: anId<OptionId>(9), text: '' },
                  ],
                },
              ],
            }),
            aSection(2),
          ],
        }),
      );

      const choice = withKeysOf(sent, answered).sections[0].questions[1];

      expect(choice.type === 'MCQ' && choice.options[3]).toMatchObject({
        key: 'new-o',
        id: anId<OptionId>(9),
      });
    });

    it('falls back on the answer’s own identifiers where the answer does not match what was sent', () => {
      const answered = fromDefinition(aDefinition());

      expect(withKeysOf(emptyDraft(), answered)).toEqual(answered);
    });
  });

  it('a new survey starts with no title, no section and one section at a time', () => {
    expect(emptyDraft()).toEqual({
      title: '',
      description: null,
      displayMode: 'SEQUENTIAL',
      sections: [],
    });
  });

  it('never gives the same key twice', () => {
    expect(new Set([newKey(), newKey(), newKey()]).size).toBe(3);
  });
});
