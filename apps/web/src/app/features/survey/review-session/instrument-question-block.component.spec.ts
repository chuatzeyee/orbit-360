import type {
  RatingQuestion,
  ReviewSessionDetail,
  SurveyImageForRater,
} from '@orbit360/contract';
import { aPicture } from '../../../shared/ui/survey-images/testing';
import { rating } from '../form/answers';
import { allSaid, found, said } from '../testing/render';
import { InstrumentQuestionBlockComponent } from './instrument-question-block.component';
import { fieldIdOf } from './review-session.state';
import {
  LIKELY,
  LISE,
  NURUL,
  RAJESH,
  REPORTS_TO_RATER,
  SECTION_B,
  STATEMENTS,
  TAN,
  aMember,
  aSession,
  submitted,
} from './testing/review-session.fixture';
import { draw, openStore } from './testing/review-session.stub';

const LISTENS = STATEMENTS[3];

function block(
  question: RatingQuestion,
  detail: ReviewSessionDetail = aSession(),
  images: readonly SurveyImageForRater[] = [],
) {
  const { store } = openStore(detail);
  const fixture = draw(InstrumentQuestionBlockComponent, { question, images });
  const host = fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(host.querySelectorAll<HTMLElement>('.pr'));
  return {
    store,
    fixture,
    host,
    rows,
    state: () => said(host.querySelector('.state')),
    groups: () => Array.from(host.querySelectorAll('[role="radiogroup"]')),
    radiosOf: (row: number) =>
      Array.from(rows()[row].querySelectorAll<HTMLInputElement>('input[type="radio"]')),
    ticked: () => rows().map((row) => row.querySelector('.nm .tick') !== null),
    captionOf: (row: number) => found(rows()[row], '.cap'),
  };
}

afterEach(() => document.body.replaceChildren());

describe('InstrumentQuestionBlockComponent: a rating question as rows of tick scales', () => {
  it('says the number as a small mark, the question once as a plain heading, and how many have an answer', () => {
    const { host, state } = block(LISTENS);

    expect(said(host.querySelector('.qn'))).toBe('4');
    expect(host.querySelectorAll('h3')).toHaveLength(1);
    expect(said(host.querySelector('h3'))).toBe(
      'Question 4. Required. Listens to other views before settling on an approach.',
    );
    expect(state()).toBe('0 of 4 answered');
    expect(host.querySelector('.state.done')).toBeNull();
    expect(host.textContent).not.toContain('About me');
  });

  it('says of an optional question that it is optional, before the wording', () => {
    expect(said(block(LIKELY).host.querySelector('h3'))).toContain('Question 7. Optional.');
  });

  it('puts the words of the scale once above the rows, under the first and the last mark', () => {
    const { host } = block(LISTENS);

    expect(allSaid(host, '.scale-head span')).toEqual(['', '', 'Never', '', '', '', 'Always', '']);
    expect(host.style.getPropertyValue('--n')).toBe('5');
  });

  it('reads the words of the scale to assistive technology, the first and the last marked as such', () => {
    const { host } = block(LISTENS);

    const words = Array.from(host.querySelectorAll<HTMLElement>('.scale-head span'));
    expect(words.some((word) => word.hasAttribute('aria-hidden'))).toBe(false);
    expect(words.filter((word) => word.classList.contains('first')).map(said)).toEqual(['Never']);
    expect(words.filter((word) => word.classList.contains('last')).map(said)).toEqual(['Always']);
  });

  it('shows the question’s pictures under its wording and before the rows, and none where it has none', () => {
    const picture = aPicture({
      kind: 'QUESTION',
      itemId: LISTENS.id,
      altText: 'A diagram of the rating scale',
      caption: 'Where each answer sits.',
    });
    const { host, rows } = block(LISTENS, aSession(), [picture]);

    const figure = found(host, 'app-survey-images.q-pictures figure');
    expect(found(figure, 'img').getAttribute('alt')).toBe(picture.altText);
    expect(found(figure, 'a').getAttribute('href')).toBe(picture.contentUrl);
    expect(said(found(figure, 'figcaption'))).toBe('Where each answer sits.');
    const heading = found(host, 'h3');
    expect(heading.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(figure.compareDocumentPosition(rows()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(block(LISTENS).host.querySelector('app-survey-images')).toBeNull();
  });

  it('says that an answer is needed on the scale of the reviewee the rater was told lacks one, and on no other', () => {
    const { store, fixture, groups, captionOf } = block(
      LISTENS,
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', {
          answers: [{ questionId: LISTENS.id, ...rating(4) }],
        }),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );
    expect(captionOf(1).classList.contains('empty')).toBe(true);
    expect(groups()[1].getAttribute('aria-invalid')).toBeNull();

    store.goTo(SECTION_B);
    fixture.detectChanges();

    expect(captionOf(1).classList.contains('empty')).toBe(false);
    expect(said(captionOf(1))).toBe('Rajesh Keswick: Answer needed');
    expect(captionOf(1).querySelector('app-icon')).not.toBeNull();
    expect(groups()[1].getAttribute('aria-invalid')).toBe('true');
    expect(groups()[1].closest('app-tick-scale')?.classList.contains('missing')).toBe(true);
    expect(said(captionOf(0))).toBe('Tansy Wynn Lowe: 4 of 5');
    expect(groups()[0].getAttribute('aria-invalid')).toBeNull();
    expect(groups()[0].closest('app-tick-scale')?.classList.contains('missing')).toBe(false);
  });

  it('draws one tick scale for each reviewee, named with the reviewee in full and the question, with every mark of the scale', () => {
    const { groups, radiosOf, rows } = block(LIKELY);

    expect(rows()).toHaveLength(4);
    expect(groups().map((group) => group.getAttribute('aria-label'))).toEqual([
      `Tansy Wynn Lowe: ${LIKELY.text}`,
      `Rajesh Keswick: ${LIKELY.text}`,
      `Nurul Hartley: ${LIKELY.text}`,
      `Lise Jo Hurst: ${LIKELY.text}`,
    ]);
    expect(radiosOf(0)).toHaveLength(10);
    expect(allSaid(rows()[1], '.nm')).toEqual(['Rajesh Keswick']);
  });

  it('binds each row to its own reviewee: a mark chosen in one row answers that reviewee alone, who then carries the tick', () => {
    const { store, fixture, radiosOf, ticked, state } = block(LISTENS);

    radiosOf(1)[2].click();
    fixture.detectChanges();

    expect(store.value(RAJESH, LISTENS.id).numericValue).toBe(3);
    expect(store.value(TAN, LISTENS.id).numericValue).toBeNull();
    expect(ticked()).toEqual([false, true, false, false]);
    expect(state()).toBe('1 of 4 answered');
  });

  it('shows the answers the store holds, and says in the done colour when every reviewee has one', () => {
    const answered = { answers: [{ questionId: LISTENS.id, ...rating(4) }] };
    const { host, radiosOf, ticked, state } = block(
      LISTENS,
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', answered),
        aMember(RAJESH, 2, 'Rajesh Keswick', answered),
        aMember(NURUL, 3, 'Nurul Hartley', answered),
        aMember(LISE, 4, 'Lise Jo Hurst', { ...REPORTS_TO_RATER, ...answered }),
      ]),
    );

    expect(radiosOf(0)[3].checked).toBe(true);
    expect(ticked()).toEqual([true, true, true, true]);
    expect(state()).toBe('4 of 4 answered');
    expect(host.querySelector('.state.done')).not.toBeNull();
  });

  it('locks the scale of a reviewee submitted earlier and leaves the others open', () => {
    const { radiosOf } = block(
      LISTENS,
      aSession([submitted(TAN, 1, 'Tansy Wynn Lowe'), aMember(RAJESH, 2, 'Rajesh Keswick')]),
    );

    expect(radiosOf(0).every((radio) => radio.disabled)).toBe(true);
    expect(radiosOf(1).every((radio) => radio.disabled)).toBe(false);
  });

  it('carries the identifiers the list of missing answers links to: the frame and each reviewee’s field', () => {
    const { host, radiosOf } = block(LISTENS);

    expect(host.id).toBe(`question-${LISTENS.id}`);
    expect(radiosOf(0)[0].id).toBe(fieldIdOf(TAN, LISTENS.id));
    expect(radiosOf(2)[0].id).toBe(fieldIdOf(NURUL, LISTENS.id));
  });

  it('gives each row the reviewee colour of its position', () => {
    const { rows } = block(LISTENS);

    expect(
      rows().map((row) => row.querySelector('app-tick-scale')?.getAttribute('data-who')),
    ).toEqual(['1', '2', '3', '4']);
    expect(rows()[0].querySelector('app-avatar')?.getAttribute('data-who')).toBe('1');
  });
});
