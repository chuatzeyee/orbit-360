import { TestBed } from '@angular/core/testing';
import { CoachApi } from './coach.api';
import { CoachStore, forgetCoachNotice } from './coach.store';
import {
  A_COMMENT,
  CoachApiStandIn,
  REPORT,
  TEXT,
  answerOf,
} from './coach.testing';

function open() {
  const api = new CoachApiStandIn();
  TestBed.configureTestingModule({
    providers: [CoachStore, { provide: CoachApi, useValue: api }],
  });
  const store = TestBed.inject(CoachStore);
  const waits: number[] = [];
  store.wait = async (seconds) => {
    waits.push(seconds);
  };
  store.about('cycle-1', REPORT);
  return { api, store, waits };
}

describe('one conversation with the coach', () => {
  beforeEach(() => forgetCoachNotice());

  it('shows the notice once in a tab', () => {
    const first = open();
    expect(first.store.noticeSeen()).toBe(false);
    first.store.acceptNotice();
    expect(first.store.noticeSeen()).toBe(true);
    TestBed.resetTestingModule();
    expect(open().store.noticeSeen()).toBe(true);
  });

  it('sends a typed message with no history, and holds the answer', async () => {
    const { api, store } = open();
    expect(await store.send('  Why the gap?  ')).toBe(true);
    expect(api.turns).toEqual([
      { cycleId: 'cycle-1', request: { message: 'Why the gap?', choice: null, history: [] } },
    ]);
    expect(store.items().map(({ kind }) => kind)).toEqual(['reader', 'coach']);
    expect(store.waiting()).toBe(false);
    expect(store.refused()).toBeNull();
  });

  it('sends a chip as a choice and never as a message', async () => {
    const { api, store } = open();
    await store.choose('GAPS');
    expect(api.turns[0].request).toEqual({ message: null, choice: 'GAPS', history: [] });
    expect(store.items()[0]).toMatchObject({ kind: 'reader', text: 'Gaps' });
  });

  it('carries the history as the function signed it: its own words for the reader’s turn, each answer unchanged', async () => {
    const { api, store } = open();
    api.answers.push(answerOf('I would like to look at the biggest gaps.'), answerOf('And then?'));
    await store.choose('GAPS');
    await store.send('And then?');
    await store.send('Third');
    const [first, second] = store.items().filter((item) => item.kind === 'coach');
    expect(api.turns[2].request.history).toEqual([
      { role: 'reader', text: 'I would like to look at the biggest gaps.' },
      { role: 'coach', reply: first.reply, signature: first.signature },
      { role: 'reader', text: 'And then?' },
      { role: 'coach', reply: second.reply, signature: second.signature },
    ]);
  });

  it('drops the oldest exchange, both halves, once the history is full', async () => {
    const { api, store } = open();
    for (let at = 1; at <= 8; at += 1) {
      await store.send(`Message ${at}`);
    }
    const { history } = api.turns[7].request;
    expect(history).toHaveLength(12);
    expect(history[0]).toEqual({ role: 'reader', text: 'Message 2' });
    expect(history.map(({ role }) => role).join()).toBe(Array(6).fill('reader,coach').join());
  });

  it.each(['', '   ', 'x'.repeat(601)])('sends nothing for a message that is empty or too long', async (text) => {
    const { api, store } = open();
    expect(await store.send(text)).toBe(false);
    expect(api.turns).toHaveLength(0);
    expect(store.items()).toHaveLength(0);
  });

  it('stops a message that says distress on the device: nothing is sent and nothing is kept', async () => {
    const { api, store } = open();
    expect(await store.send('I cannot go on after reading this')).toBe(false);
    expect(api.turns).toHaveLength(0);
    expect(store.items()).toHaveLength(0);
    expect(store.distress()).toBe(true);
    store.leaveDistress();
    expect(store.distress()).toBe(false);
  });

  it('draws what a reply shows from the report on the page, and leaves out what the report does not hold', async () => {
    const { api, store } = open();
    api.answers.push(
      answerOf('Tell me', {
        quotes: [
          { questionId: TEXT.id, group: 'DIRECT_REPORT', text: A_COMMENT },
          { questionId: TEXT.id, group: 'DIRECT_REPORT', text: 'Invented by a model.' },
        ],
      }),
    );
    await store.send('Tell me');
    const [, coach] = store.items();
    expect(coach.kind === 'coach' && coach.drawn.quotes.map(({ text }) => text)).toEqual([A_COMMENT]);
  });

  it('waits out busy once, and only once', async () => {
    const { api, store, waits } = open();
    api.answers.push({ kind: 'REFUSED', code: 'COACH_BUSY', retryAfterSeconds: 7 });
    await store.send('Hello there');
    expect(waits).toEqual([7]);
    expect(api.turns).toHaveLength(2);
    expect(store.refused()).toBeNull();

    api.answers.push(
      { kind: 'REFUSED', code: 'COACH_BUSY', retryAfterSeconds: 500 },
      { kind: 'REFUSED', code: 'COACH_BUSY' },
    );
    await store.send('Again');
    expect(waits).toEqual([7, 60]);
    expect(api.turns).toHaveLength(4);
    expect(store.refused()).toBe('COACH_BUSY');
  });

  it('holds a refusal as its code, keeps the message, and sends it again on Try again', async () => {
    const { api, store } = open();
    api.answers.push({ kind: 'REFUSED', code: 'COACH_UNAVAILABLE' });
    await store.send('Hello there');
    expect(store.refused()).toBe('COACH_UNAVAILABLE');
    expect(store.items()).toHaveLength(1);
    await store.retry();
    expect(api.turns[1].request.message).toBe('Hello there');
    expect(store.refused()).toBeNull();
    expect(store.items()).toHaveLength(2);
  });

  it('says one thing when the call itself fails', async () => {
    const { api, store } = open();
    api.answers.push(new Error('offline'));
    await store.send('Hello there');
    expect(store.refused()).toBe('COACH_UNAVAILABLE');
  });

  it('lets a message that was never answered give way to the next', async () => {
    const { api, store } = open();
    api.answers.push({ kind: 'REFUSED', code: 'COACH_UNAVAILABLE' });
    await store.send('First');
    await store.send('Second');
    expect(store.items().map((item) => item.kind === 'reader' && item.text)).toEqual(['Second', false]);
    expect(api.turns[1].request.history).toEqual([]);
  });

  it('starts a new conversation with the function after a refused history, and keeps the page', async () => {
    const { api, store } = open();
    await store.send('First');
    api.answers.push({ kind: 'REFUSED', code: 'COACH_HISTORY_REFUSED' });
    await store.send('Second');
    expect(store.refused()).toBe('COACH_HISTORY_REFUSED');
    await store.retry();
    expect(api.turns[2].request).toMatchObject({ message: 'Second', history: [] });
    expect(store.items()).toHaveLength(4);
    await store.send('Third');
    expect(api.turns[3].request.history).toHaveLength(2);
  });

  it.each(['COACH_OFF', 'REPORT_NOT_FOUND'] as const)('says the coach is off when a switch was turned in mid conversation (%s)', async (code) => {
    const { api, store } = open();
    api.answers.push({ kind: 'REFUSED', code });
    await store.send('Hello there');
    expect(store.off()).toBe(true);
  });

  it('asks once whether it was useful, after the fourth reply, and sends yes or no and nothing else', async () => {
    const { api, store } = open();
    for (let at = 1; at <= 3; at += 1) {
      await store.send(`Message ${at}`);
    }
    expect(store.askUseful()).toBe(false);
    await store.send('Message 4');
    expect(store.askUseful()).toBe(true);
    await store.answerUseful(true);
    expect(api.usefuls).toEqual([true]);
    expect(store.askUseful()).toBe(false);
    expect(store.thanked()).toBe(true);
  });

  it('starts afresh for another cycle', async () => {
    const { store } = open();
    await store.send('Hello there');
    store.about('cycle-2', REPORT);
    expect(store.items()).toHaveLength(0);
  });

  it('puts nothing in the browser’s storage', async () => {
    const { store } = open();
    store.acceptNotice();
    await store.send('Hello there');
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });
});
