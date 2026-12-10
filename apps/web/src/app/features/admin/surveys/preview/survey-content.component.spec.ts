import type { SurveyDefinition } from '@orbit360/contract';
import { fromDefinition } from '../draft/draft-model';
import { allSaid, render, said } from '../testing/render.testing';
import {
  aChoice,
  aDefinition,
  aRating,
  aSection,
  aText,
} from '../testing/survey.testing';
import { SurveyContentComponent } from './survey-content.component';

function draw(definition: SurveyDefinition = aDefinition()) {
  const fixture = render(SurveyContentComponent, {
    draft: fromDefinition(definition),
  });
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

describe('SurveyContentComponent: the whole survey for an author to read', () => {
  afterEach(() => document.body.replaceChildren());

  it('shows every section with its position, name and description, in order', () => {
    const { root } = draw(
      aDefinition({
        sections: [
          aSection(1, {
            name: 'Working with others',
            description: 'How people work together.',
          }),
          aSection(2, { name: 'In your words' }),
        ],
      }),
    );

    expect(allSaid(root, 'section > h3')).toEqual([
      '1. Working with others',
      '2. In your words',
    ]);
    expect(said(root.querySelector('section .about'))).toBe(
      'How people work together.',
    );
  });

  it('shows every question with its title, its category, its wording and its control', () => {
    const { root } = draw();
    const entries = Array.from(root.querySelectorAll<HTMLElement>('.entry'));

    expect(entries).toHaveLength(3);
    expect(said(entries[0].querySelector('.about-question'))).toBe(
      'Question 101, Category: Communication',
    );
    expect(said(entries[0].querySelector('[role="heading"]'))).toBe(
      'Does question 101.',
    );
    expect(entries[0].querySelector('app-stars')).not.toBeNull();
    expect(entries[1].querySelectorAll('fieldset label')).toHaveLength(3);
    expect(entries[2].querySelector('textarea')).not.toBeNull();
  });

  it('numbers the questions of each section by their position in it', () => {
    const { root } = draw(
      aDefinition({
        sections: [
          aSection(1, { questions: [aRating(1), aText(2)] }),
          aSection(2, { questions: [aChoice(3)] }),
        ],
      }),
    );

    expect(allSaid(root, '.q-num')).toEqual(['1', '2', '1']);
  });

  it('shows both wordings: the self-assessment wording where there is one, and that the question text serves where there is none', () => {
    const { root } = draw(
      aDefinition({
        sections: [
          aSection(1, {
            questions: [
              aRating(1, {
                text: 'Communicates clearly',
                selfText: 'I communicate clearly',
              }),
              aRating(2, { text: 'Listens' }),
            ],
          }),
        ],
      }),
    );

    expect(allSaid(root, '.self')).toEqual([
      'Self-assessment: I communicate clearly',
      'Self-assessment uses the question text.',
    ]);
  });

  it('holds nothing that edits: no field that can be typed into, no button and no link', () => {
    const { root } = draw();

    expect(root.querySelectorAll('button, a')).toHaveLength(0);
    const controls = Array.from(
      root.querySelectorAll<HTMLInputElement>('input, textarea, select'),
    );
    expect(controls.length).toBeGreaterThan(0);
    expect(controls.every((control) => control.disabled)).toBe(true);
  });

  it('a section with no question says so', () => {
    const { root } = draw(
      aDefinition({ sections: [aSection(1, { questions: [] })] }),
    );

    expect(said(root.querySelector('.none'))).toBe(
      'No questions yet',
    );
  });

  it('shows names and titles that look like markup exactly as typed', () => {
    const { root } = draw(
      aDefinition({
        sections: [
          aSection(1, {
            name: '<b>Bold</b>',
            questions: [aRating(1, { title: '<i>Title</i>' })],
          }),
        ],
      }),
    );

    expect(said(root.querySelector('section > h3'))).toBe('1. <b>Bold</b>');
    expect(root.querySelector('b, i')).toBeNull();
  });
});
