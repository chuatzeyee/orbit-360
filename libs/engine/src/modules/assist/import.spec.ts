import {
  IMPORT_LIMITS,
  jsonOf,
  pastedQuestionnaire,
  plainProblems,
} from './import';
import { questionnaireFormat } from './prompts';

const GOOD = JSON.stringify(questionnaireFormat());

describe('a pasted questionnaire', () => {
  it('becomes a draft with the scale and settings filled in', () => {
    const pasted = pastedQuestionnaire(GOOD);
    expect(pasted.ok).toBe(true);
    if (pasted.ok) {
      expect(pasted.value.title).toBe('Working together');
      expect(pasted.value.sections).toHaveLength(2);
      expect(pasted.value.sections[0].questions[0]).toMatchObject({
        type: 'RATING',
        isRequired: true,
        scale: { min: 1, max: 5 },
      });
    }
  });

  it('is read out of code fences and surrounding words', () => {
    const pasted = pastedQuestionnaire(
      'Here you are:\n```json\n' + GOOD + '\n```\nAnything else? {not this}',
    );
    expect(pasted.ok).toBe(true);
  });

  it('is refused by size before anything is read', () => {
    const big = ' '.repeat(IMPORT_LIMITS.questionnaireBytes) + GOOD;
    const pasted = pastedQuestionnaire(big);
    expect(pasted).toEqual({
      ok: false,
      problems: [{ path: '', message: 'This is larger than 60 kB' }],
    });
  });

  it.each([
    ['no JSON', 'nothing here', 'No JSON was found in this'],
    ['cut short', '{"title": "A", "sections": [', 'The JSON is cut short'],
    ['not JSON', '{title: A}', 'This is not valid JSON'],
  ])('is refused where there is %s', (_what, text, message) => {
    expect(pastedQuestionnaire(text)).toEqual({
      ok: false,
      problems: [{ path: '', message }],
    });
  });

  it('is refused where it has a field the shape does not take, a kind it does not know, or too many questions', () => {
    const base = questionnaireFormat();
    const extra = { ...base, script: 'alert(1)' };
    expect(pastedQuestionnaire(JSON.stringify(extra)).ok).toBe(false);
    const kind = {
      ...base,
      sections: [
        {
          name: 'A',
          questions: [{ kind: 'MCQ', title: 'A', text: 'B', category: 'C' }],
        },
      ],
    };
    expect(pastedQuestionnaire(JSON.stringify(kind)).ok).toBe(false);
    const question = base.sections[0].questions[0];
    const many = {
      title: 'Many',
      sections: [0, 1].map((at) => ({
        name: `S${at}`,
        questions: Array.from({ length: 31 }, () => question),
      })),
    };
    expect(pastedQuestionnaire(JSON.stringify(many)).ok).toBe(false);
  });

  it('never runs what is pasted, and a prototype key does no harm', () => {
    const before = Object.keys(Object.prototype).length;
    const text =
      '{"__proto__": {"polluted": true}, "title": "A", "sections": []}';
    expect(pastedQuestionnaire(text).ok).toBe(false);
    expect(Object.keys(Object.prototype)).toHaveLength(before);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it('finds the object that a brace inside a string does not close', () => {
    expect(jsonOf('x {"a": "}{", "b": {"c": 1}} y', 1000)).toEqual({
      ok: true,
      value: { a: '}{', b: { c: 1 } },
    });
  });
});

describe('what is wrong with a pasted text, in plain words', () => {
  it('says where by number and what in words, with no word of the validator', () => {
    expect(
      plainProblems([
        { path: 'sections', message: 'Invalid input: expected array, received string' },
        { path: 'schemaVersion', message: '"schemaVersion" must be 2.' },
        { path: 'sections.0.questions.1.title', message: 'Invalid input: expected string, received undefined' },
        { path: '', message: 'No JSON was found in this' },
        { path: 'sections.2.name', message: 'Enter a name for the section.' },
      ]),
    ).toEqual([
      'Sections must be a list',
      'Schema version must be 2',
      'Section 1, question 2, title is missing',
      'No JSON was found in this',
      'Section 3, name: Enter a name for the section',
    ]);
  });

  it('puts every refusal of a pasted questionnaire into such words', () => {
    const base = questionnaireFormat();
    const wrong = [
      { ...base, sections: 'none' },
      { ...base, script: 'alert(1)' },
      { ...base, title: '' },
      { ...base, sections: [{ name: 'A', questions: [{ kind: 'MCQ', title: 'A', text: 'B', category: 'C' }] }] },
      { ...base, sections: [{ name: 'A', questions: [] }] },
      { title: 7 },
    ];
    for (const each of wrong) {
      const pasted = pastedQuestionnaire(JSON.stringify(each));
      expect(pasted.ok).toBe(false);
      const lines = pasted.ok ? [] : plainProblems(pasted.problems);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line).not.toMatch(/Invalid input|received|Unrecognized|Too small|Too big|expected|\.$|\w\.\d/);
        expect(line).toMatch(/^[A-Z]/);
      }
    }
  });
});
