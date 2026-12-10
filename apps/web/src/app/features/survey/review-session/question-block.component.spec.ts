import type { SurveyQuestion } from '@orbit360/contract';
import { rating } from '../form/answers';
import { said } from '../testing/render';
import { QuestionBlockComponent } from './question-block.component';
import {
  ANYTHING_ELSE,
  LIKELY,
  LISE,
  NURUL,
  ONE_THING,
  PATTERN,
  RAJESH,
  REPORTS_TO_RATER,
  STATEMENTS,
  TAN,
  aMember,
  aSession,
} from './testing/review-session.fixture';
import { draw, openStore } from './testing/review-session.stub';

const LISTENS = STATEMENTS[3];

function block(question: SurveyQuestion, detail = aSession()) {
  const { store } = openStore(detail);
  const fixture = draw(QuestionBlockComponent, { question });
  const host = fixture.nativeElement as HTMLElement;
  return {
    store,
    fixture,
    host,
    meta: () => said(host.querySelector('.q-meta')),
  };
}

afterEach(() => document.body.replaceChildren());

describe('QuestionBlockComponent: one question, asked once for every reviewee', () => {
  it('shows the question once, with its number in the whole form and its wording for a rater', () => {
    const { host } = block(LISTENS);

    expect(host.querySelectorAll('h3')).toHaveLength(1);
    expect(said(host.querySelector('h3'))).toBe(
      '4Question 4. Listens to other views before settling on an approach.',
    );
    expect(host.textContent).not.toContain('About me');
  });

  it('says that it is required and who still lacks an answer, by name, then that it is answered for all four', () => {
    const answered = { answers: [{ questionId: LISTENS.id, ...rating(4) }] };
    const { store, fixture, meta } = block(
      LISTENS,
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', answered),
        aMember(RAJESH, 2, 'Rajesh Keswick', answered),
        aMember(NURUL, 3, 'Nurul Hartley', answered),
        aMember(LISE, 4, 'Lise Jo Hurst', REPORTS_TO_RATER),
      ]),
    );

    expect(meta()).toBe('Required. Still needed for Lise Jo Hurst.');

    store.answer(LISE, LISTENS.id, rating(2));
    fixture.detectChanges();

    expect(meta()).toBe('Required. Answered for all four.');
  });

  it('says of an optional question that it is optional, and of an optional comment that it is written for each person', () => {
    expect(block(LIKELY).meta()).toBe('Optional.');
    expect(block(ANYTHING_ELSE).meta()).toBe(
      'Optional. Written separately for each person.',
    );
  });

  it('says what the two ends of a rating scale mean, in the author’s words', () => {
    const { host } = block(LIKELY);

    expect(said(host.querySelector('.q-ends'))).toBe(
      '1 means not at all likely. 10 means certain.',
    );
  });

  it('answers a rating or a choice in a cell for each reviewee, and a comment under tabs', () => {
    expect(
      block(LISTENS).host.querySelectorAll('app-answer-cell'),
    ).toHaveLength(4);
    expect(
      block(PATTERN).host.querySelectorAll('app-answer-cell fieldset'),
    ).toHaveLength(4);

    const text = block(ONE_THING).host;
    expect(text.querySelectorAll('[role="tab"]')).toHaveLength(4);
    expect(text.querySelector('app-answer-cell')).toBeNull();
  });

  it('each set of options is described by the line that says an answer is required', () => {
    const { host } = block(PATTERN);
    const meta = host.querySelector('.q-meta');

    expect(meta?.id).toBeTruthy();
    expect(
      Array.from(host.querySelectorAll('fieldset'), (set) =>
        set.getAttribute('aria-describedby'),
      ),
    ).toEqual(Array(4).fill(meta?.id));
  });
});
