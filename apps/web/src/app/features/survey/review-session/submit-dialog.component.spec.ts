import { allSaid, control, said } from '../testing/render';
import { refused } from '../testing/assignments.fixture';
import { ReviewSubmitDialogComponent } from './submit-dialog.component';
import {
  AT_10_47,
  LIM,
  NURUL,
  RAJESH,
  RATERS_MANAGER,
  REPORTS_TO_RATER,
  TAN,
  aMember,
  aSession,
  firstAnswered,
} from './testing/review-session.fixture';
import { draw, openStore } from './testing/review-session.stub';

const COMPLETE = { answers: firstAnswered(12) };

function allReady() {
  return aSession([
    aMember(TAN, 1, 'Tan Wei Ling', COMPLETE),
    aMember(RAJESH, 2, 'Rajesh Kumar', COMPLETE),
    aMember(NURUL, 3, 'Nurul Huda', COMPLETE),
    aMember(LIM, 4, 'Lim Jia Hui', { ...REPORTS_TO_RATER, ...COMPLETE }),
  ]);
}

function dialog(detail = allReady()) {
  const { store, api } = openStore(detail);
  const fixture = draw(ReviewSubmitDialogComponent);
  const host = fixture.nativeElement as HTMLElement;
  const facts = () =>
    Array.from(host.querySelectorAll('dl div'), (fact) => [
      said(fact.querySelector('dt')),
      said(fact.querySelector('dd')),
    ]);
  return { store, api, fixture, host, facts };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('ReviewSubmitDialogComponent: the confirmation before submitting', () => {
  it('says that it cannot be changed and names the reviewees in the two groups, in words', () => {
    const { store, fixture, host, facts } = dialog();

    store.pressSubmitAll();
    fixture.detectChanges();

    expect(host.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    expect(said(host.querySelector('h2'))).toBe(
      'Submit feedback for four reviewees?',
    );
    // The fixture leaves three optional questions without an answer.
    expect(allSaid(host, '.modal-in > p')).toEqual([
      'Submitted feedback cannot be changed.',
      'Three optional questions have no answer. You can still answer them before you submit. Show unanswered questions',
    ]);
    expect(facts()).toEqual([
      [
        'Combined with other peers’ answers',
        'Tan Wei Ling, Rajesh Kumar, Nurul Huda',
      ],
      ['Shown with your name', 'Lim Jia Hui'],
    ]);
  });

  it('names who will be submitted and who will not, for one reviewee', () => {
    const { store, fixture, host, facts } = dialog();

    store.pressSubmitOne(LIM);
    fixture.detectChanges();

    expect(said(host.querySelector('h2'))).toBe(
      'Submit feedback for Lim Jia Hui?',
    );
    expect(facts()).toEqual([
      ['Shown with your name', 'Lim Jia Hui'],
      ['Still to submit', 'Tan Wei Ling, Rajesh Kumar, Nurul Huda'],
    ]);
  });

  it('a reviewee who is the rater’s own manager is named among the direct reports’ answers', () => {
    const { store, fixture, facts } = dialog(
      aSession([
        aMember(TAN, 1, 'Tan Wei Ling', COMPLETE),
        aMember(RAJESH, 2, 'Dr Oda Bea Linden', {
          ...RATERS_MANAGER,
          ...COMPLETE,
        }),
      ]),
    );

    store.pressSubmitAll();
    fixture.detectChanges();

    expect(facts()).toEqual([
      ['Combined with other peers’ answers', 'Tan Wei Ling'],
      ['Combined with other direct reports’ answers', 'Dr Oda Bea Linden'],
    ]);
  });

  it('"Keep editing" closes it, and nothing has been submitted or changed', () => {
    const { store, api, fixture, host } = dialog();
    store.pressSubmitAll();
    fixture.detectChanges();

    control(host, 'Keep editing').click();
    fixture.detectChanges();

    expect(store.confirming()).toBe(false);
    expect(api.submissions).toHaveLength(0);
    expect(api.saves).toHaveLength(0);
    expect(store.reviewees().every((r) => r.condition === 'EDITABLE')).toBe(
      true,
    );
  });

  it('Escape closes it without submitting', () => {
    const { store, api, fixture, host } = dialog();
    store.pressSubmitAll();
    fixture.detectChanges();
    const element = host.querySelector('dialog') as HTMLDialogElement;

    const cancel = new Event('cancel', { cancelable: true });
    element.dispatchEvent(cancel);
    element.close();
    fixture.detectChanges();

    expect(cancel.defaultPrevented).toBe(false);
    expect(store.confirming()).toBe(false);
    expect(api.submissions).toHaveLength(0);
  });

  it('the confirming button submits once, shows busy meanwhile, and a second press sends nothing', async () => {
    const { store, api, fixture, host } = dialog();
    store.pressSubmitAll();
    fixture.detectChanges();
    const confirm = control(host, 'Submit feedback');

    confirm.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    confirm.click();
    await vi.advanceTimersByTimeAsync(0);

    expect(api.submissions).toHaveLength(1);
    expect(confirm.getAttribute('aria-busy')).toBe('true');

    api.submissions[0].answer.next({
      state: 'SUBMITTED',
      submissions: [TAN, RAJESH, NURUL, LIM].map((assignmentId) => ({
        assignmentId,
        submittedAt: AT_10_47,
        wasAlreadySubmitted: false,
      })),
    });
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(store.confirming()).toBe(false);
    expect(host.querySelector('dialog')?.hasAttribute('open')).toBe(false);
  });

  it('a failure nobody foresaw is said in the dialog: nothing was submitted, the reference, and trying again', async () => {
    const { store, api, fixture, host } = dialog();
    store.pressSubmitAll();
    fixture.detectChanges();
    control(host, 'Submit feedback').click();
    await vi.advanceTimersByTimeAsync(0);

    api.submissions[0].answer.error(
      refused('INTERNAL_ERROR', undefined, 'req-9'),
    );
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(allSaid(host, '[role="alert"] p')).toEqual([
      'Nothing was submitted.',
      'Try again. If it keeps happening, quote this reference: req-9.',
    ]);
    expect(host.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    expect(
      control(host, 'Submit feedback').getAttribute('aria-busy'),
    ).toBeNull();
  });
});
