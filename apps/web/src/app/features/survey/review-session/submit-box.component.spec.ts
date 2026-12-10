import { NoAnswer } from '../../../core/api/api-failure';
import { rating } from '../form/answers';
import { allSaid, control, said } from '../testing/render';
import { fieldIdOf } from './review-session.state';
import { ReviewSubmitBoxComponent } from './submit-box.component';
import {
  LISE,
  NURUL,
  PATTERN,
  RAJESH,
  REPORTS_TO_RATER,
  STATEMENTS,
  TAN,
  aMember,
  aSession,
  firstAnswered,
  submitted,
} from './testing/review-session.fixture';
import { draw, openStore } from './testing/review-session.stub';

const COMPLETE = { answers: firstAnswered(12) };

/** Tansy Wynn Lowe and Rajesh Keswick complete; Nurul Hartley two short; Lise Jo Hurst five short. */
function twoReady() {
  return aSession([
    aMember(TAN, 1, 'Tansy Wynn Lowe', COMPLETE),
    aMember(RAJESH, 2, 'Rajesh Keswick', COMPLETE),
    aMember(NURUL, 3, 'Nurul Hartley', { answers: firstAnswered(10) }),
    aMember(LISE, 4, 'Lise Jo Hurst', {
      ...REPORTS_TO_RATER,
      answers: firstAnswered(7),
    }),
  ]);
}

function box(detail = twoReady()) {
  const { store, api } = openStore(detail);
  const fixture = draw(ReviewSubmitBoxComponent);
  const host = fixture.nativeElement as HTMLElement;
  return {
    store,
    api,
    fixture,
    host,
    main: () => control(host, 'Submit feedback'),
    toggle: () => control(host, 'Submit for one reviewee'),
    rows: () => Array.from(host.querySelectorAll<HTMLElement>('.one-list li')),
  };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('ReviewSubmitBoxComponent: "Submit feedback"', () => {
  it('says how many required answers are still to go, across the reviewees not yet submitted', () => {
    const { host, store, fixture } = box();

    expect(said(host.querySelector('.submit-left'))).toBe(
      '7 required answers to go',
    );

    store.answer(NURUL, PATTERN.id, {
      numericValue: null,
      textValue: null,
      selectedOptionIds: [PATTERN.options[0].id],
    });
    fixture.detectChanges();
    expect(said(host.querySelector('.submit-left'))).toBe(
      '6 required answers to go',
    );
  });

  it('is unavailable, not hidden, and says what it is waiting for', () => {
    const { main, host } = box();
    const why = host.querySelector(
      `[id="${main().getAttribute('aria-describedby')}"]`,
    );

    expect(main().getAttribute('aria-disabled')).toBe('true');
    expect(main().hasAttribute('disabled')).toBe(false);
    expect(said(why)).toBe(
      'Opens when every required answer is in.',
    );
  });

  it('pressed while unavailable it sends nothing and the form lists what is missing by reviewee', () => {
    const { main, store, api } = box();

    main().click();

    expect(store.confirming()).toBe(false);
    expect(api.submissions).toHaveLength(0);
    // Required by reviewee first; optional questions skipped follow, never marked.
    const required = store
      .summary()
      ?.errors.filter((error) => !error.message.includes('optional'));
    expect(required?.map((error) => error.message)).toEqual([
      'Question 9, Lise Jo Hurst',
      'Question 10, Lise Jo Hurst',
      'Question 11, Lise Jo Hurst',
      'Question 12, Nurul Hartley',
      'Question 12, Lise Jo Hurst',
      'Question 14, Nurul Hartley',
      'Question 14, Lise Jo Hurst',
    ]);
  });

  it('is available once every reviewee not yet submitted is complete, and then asks for confirmation', () => {
    const { main, store, host } = box(
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick', COMPLETE),
        aMember(NURUL, 3, 'Nurul Hartley', COMPLETE),
      ]),
    );

    expect(main().getAttribute('aria-disabled')).toBeNull();
    expect(said(host.querySelector('.submit-left'))).toBe(
      'All 24 required answers are in.',
    );

    main().click();

    expect(store.confirming()).toBe(true);
    expect(store.asking().submitting.map((r) => r.name)).toEqual([
      'Rajesh Keswick',
      'Nurul Hartley',
    ]);
  });

  it('says that nothing was submitted when the save before it could not be made', async () => {
    vi.useFakeTimers();
    const { store, api, fixture, host } = box(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', COMPLETE),
        aMember(RAJESH, 2, 'Rajesh Keswick', COMPLETE),
      ]),
    );
    store.answer(TAN, STATEMENTS[0].id, rating(5));
    store.pressSubmitAll();
    void store.confirmSubmit();
    await vi.advanceTimersByTimeAsync(0);

    api.saves[0].answer.error(new NoAnswer());
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(said(host.querySelector('[role="alert"]'))).toBe(
      'Your answers could not be saved, so nothing was submitted. They are still on this page. Try again.',
    );
  });
});

describe('ReviewSubmitBoxComponent: "Submit for one reviewee"', () => {
  it('opens a list with one row for each reviewee not yet submitted, each with their count in words', () => {
    const { toggle, rows, fixture, host } = box(
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick', COMPLETE),
        aMember(NURUL, 3, 'Nurul Hartley', { answers: firstAnswered(10) }),
      ]),
    );
    const list = host.querySelector(
      `[id="${toggle().getAttribute('aria-controls')}"]`,
    ) as HTMLElement;

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(list.hidden).toBe(true);

    toggle().click();
    fixture.detectChanges();

    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(list.hidden).toBe(false);
    expect(allSaid(host, '.one-list b')).toEqual([
      'Rajesh Keswick',
      'Nurul Hartley',
    ]);
    expect(allSaid(host, '.one-list .one-count')).toEqual([
      '12 of 12 required answers',
      '10 of 12 required answers',
    ]);
    expect(
      rows().map((row) =>
        row.querySelector('button')?.getAttribute('aria-label'),
      ),
    ).toEqual([
      'Submit feedback for Rajesh Keswick',
      'Submit feedback for Nurul Hartley',
    ]);
  });

  it('a complete reviewee’s button asks for confirmation for her alone', () => {
    const { toggle, rows, fixture, store } = box();
    toggle().click();
    fixture.detectChanges();
    const button = rows()[0].querySelector('button') as HTMLButtonElement;

    expect(button.getAttribute('aria-disabled')).toBeNull();
    button.click();

    expect(store.confirming()).toBe(true);
    expect(store.asking().submitting.map((r) => r.name)).toEqual([
      'Tansy Wynn Lowe',
    ]);
  });

  it('an incomplete reviewee’s button is unavailable: pressed, it sends nothing and lists his missing questions', () => {
    const { toggle, rows, fixture, store, api } = box();
    toggle().click();
    fixture.detectChanges();
    const button = rows()[2].querySelector('button') as HTMLButtonElement;

    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();

    expect(store.confirming()).toBe(false);
    expect(api.submissions).toHaveLength(0);
    expect(store.summary()?.heading).toMatch(
      /^Two required answers are still missing for Nurul Hartley\./,
    );
    expect(store.summary()?.errors.slice(0, 2)).toEqual([
      {
        fieldId: fieldIdOf(NURUL, PATTERN.id),
        message: 'Question 12, Nurul Hartley',
      },
      { fieldId: expect.any(String), message: 'Question 14, Nurul Hartley' },
    ]);
  });
});
