import { NoAnswer } from '../../../core/api/api-failure';
import { rating } from '../form/answers';
import { allSaid, control, said } from '../testing/render';
import { fieldIdOf } from './review-session.state';
import { ReviewSubmitBoxComponent } from './submit-box.component';
import {
  LIM,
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

/** Tan Wei Ling and Rajesh Kumar complete; Nurul Huda two short; Lim Jia Hui five short. */
function twoReady() {
  return aSession([
    aMember(TAN, 1, 'Tan Wei Ling', COMPLETE),
    aMember(RAJESH, 2, 'Rajesh Kumar', COMPLETE),
    aMember(NURUL, 3, 'Nurul Huda', { answers: firstAnswered(10) }),
    aMember(LIM, 4, 'Lim Jia Hui', {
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
      'Question 9, Lim Jia Hui',
      'Question 10, Lim Jia Hui',
      'Question 11, Lim Jia Hui',
      'Question 12, Nurul Huda',
      'Question 12, Lim Jia Hui',
      'Question 14, Nurul Huda',
      'Question 14, Lim Jia Hui',
    ]);
  });

  it('is available once every reviewee not yet submitted is complete, and then asks for confirmation', () => {
    const { main, store, host } = box(
      aSession([
        submitted(TAN, 1, 'Tan Wei Ling'),
        aMember(RAJESH, 2, 'Rajesh Kumar', COMPLETE),
        aMember(NURUL, 3, 'Nurul Huda', COMPLETE),
      ]),
    );

    expect(main().getAttribute('aria-disabled')).toBeNull();
    expect(said(host.querySelector('.submit-left'))).toBe(
      'All 24 required answers are in.',
    );

    main().click();

    expect(store.confirming()).toBe(true);
    expect(store.asking().submitting.map((r) => r.name)).toEqual([
      'Rajesh Kumar',
      'Nurul Huda',
    ]);
  });

  it('says that nothing was submitted when the save before it could not be made', async () => {
    vi.useFakeTimers();
    const { store, api, fixture, host } = box(
      aSession([
        aMember(TAN, 1, 'Tan Wei Ling', COMPLETE),
        aMember(RAJESH, 2, 'Rajesh Kumar', COMPLETE),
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
        submitted(TAN, 1, 'Tan Wei Ling'),
        aMember(RAJESH, 2, 'Rajesh Kumar', COMPLETE),
        aMember(NURUL, 3, 'Nurul Huda', { answers: firstAnswered(10) }),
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
      'Rajesh Kumar',
      'Nurul Huda',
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
      'Submit feedback for Rajesh Kumar',
      'Submit feedback for Nurul Huda',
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
      'Tan Wei Ling',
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
      /^Two required answers are still missing for Nurul Huda\./,
    );
    expect(store.summary()?.errors.slice(0, 2)).toEqual([
      {
        fieldId: fieldIdOf(NURUL, PATTERN.id),
        message: 'Question 12, Nurul Huda',
      },
      { fieldId: expect.any(String), message: 'Question 14, Nurul Huda' },
    ]);
  });
});
