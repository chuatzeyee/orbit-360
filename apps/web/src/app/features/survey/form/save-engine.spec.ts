import type {
  AssignmentId,
  IsoDateTime,
  RefusedMemberAnswer,
  SaveReviewSessionAnswersRequest,
  SaveReviewSessionAnswersResult,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { NUMERIC, SLIDER, STARS, TEXT } from '../testing/version.fixture';
import { changeOf, comment, rating } from './answers';
import { MemberAnswers } from './member-answers';
import { SaveEngine } from './save-engine';
import type { SaveTransport } from './save-transport';

const ASSIGNMENT = 'd0000000-0000-4000-8000-000000000001' as AssignmentId;
const AT_10_42 = '2026-11-26T02:42:00.000Z' as IsoDateTime;
const AT_10_45 = '2026-11-26T02:45:00.000Z' as IsoDateTime;

interface Sent {
  readonly at: number;
  readonly request: SaveReviewSessionAnswersRequest;
  readonly answer: Subject<SaveReviewSessionAnswersResult>;
}

/** A form of one member, an engine, and a transport that records what it is sent. */
function setUp() {
  const sent: Sent[] = [];
  const answered = new WeakSet<Sent>();
  const transport: SaveTransport = {
    save: (request) => {
      const answer = new Subject<SaveReviewSessionAnswersResult>();
      sent.push({ at: Date.now(), request, answer });
      return answer;
    },
  };
  const member = new MemberAnswers(ASSIGNMENT, [], 0, 'PENDING');
  const refusedForGood = vi.fn();
  const engine = new SaveEngine([member], transport, refusedForGood);
  /** The rater changes an answer, as the form's store does it. */
  const change = (...[questionId, value]: Parameters<MemberAnswers['set']>) => {
    member.set(questionId, value);
    engine.changed();
  };
  /** The server stores the save and says so. */
  const confirm = (
    save: Sent,
    savedAt: IsoDateTime | null = AT_10_42,
    refused: readonly RefusedMemberAnswer[] = [],
  ) => {
    answered.add(save);
    save.answer.next({
      savedAt,
      members: [
        {
          assignmentId: ASSIGNMENT,
          status: 'IN_PROGRESS',
          saveCounter: save.request.members[0].saveCounter + 1,
        },
      ],
      refused,
    });
    save.answer.complete();
  };
  /** The saves the server has not yet answered. */
  const awaiting = () => sent.filter((save) => !answered.has(save));
  return { sent, member, engine, change, confirm, awaiting, refusedForGood };
}

const brokenServer = new ApiFailure(
  500,
  'INTERNAL_ERROR',
  'Broken.',
  undefined,
  'req-1',
);
const cycleClosed = new ApiFailure(
  409,
  'ASSIGNMENT_CYCLE_CLOSED',
  'Closed.',
  undefined,
  'req-2',
);

describe('SaveEngine: when a save is sent, and what may be said of it', () => {
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  it('an untouched form sends nothing', () => {
    const { sent, engine } = setUp();

    vi.advanceTimersByTime(60_000);

    expect(sent).toHaveLength(0);
    expect(engine.state()).toBe('IDLE');
  });

  it('sends a save within 2 seconds of one change, and says saved only when the server has confirmed', () => {
    const { sent, engine, change, confirm } = setUp();

    change(STARS.id, rating(4));
    expect(engine.status().state).toBe('SAVING');
    vi.advanceTimersByTime(1_999);
    expect(sent).toHaveLength(0);
    vi.advanceTimersByTime(1);

    expect(sent).toHaveLength(1);
    expect(engine.state()).toBe('SAVING');
    expect(engine.status()).toMatchObject({ state: 'SAVING', savedAt: null });

    confirm(sent[0]);

    expect(engine.state()).toBe('IDLE');
    expect(engine.status()).toEqual({
      state: 'SAVED',
      savedAt: AT_10_42,
      notSaved: 0,
      canTryAgain: false,
    });
  });

  it('a save states the one changed answer, with the counter last received', () => {
    const { sent, change } = setUp();

    change(NUMERIC.id, rating(8));
    vi.advanceTimersByTime(2_000);

    expect(sent[0].request).toEqual({
      members: [
        {
          assignmentId: ASSIGNMENT,
          saveCounter: 0,
          answers: [changeOf(NUMERIC.id, rating(8))],
        },
      ],
    });
  });

  it('with a change every second for 20 seconds, no change waits more than 5 seconds', () => {
    const { sent, change, confirm, awaiting } = setUp();
    // When each change was made, and which save is the first sent after it.
    const changes: { readonly at: number; readonly nextSave: number }[] = [];

    for (let second = 0; second < 20; second += 1) {
      changes.push({ at: Date.now(), nextSave: sent.length });
      change(TEXT.id, comment(`Typed for ${second} seconds`));
      vi.advanceTimersByTime(1_000);
      // The server answers each save at once.
      awaiting().forEach((save) => confirm(save));
    }
    vi.advanceTimersByTime(5_000);

    expect(sent.length).toBeGreaterThan(1);
    for (const { at, nextSave } of changes) {
      expect(sent[nextSave].at - at).toBeLessThanOrEqual(5_000);
    }
  });

  it('while a save is awaiting its answer nothing is blocked, no second save is sent, and what changed meanwhile is in the next', () => {
    const { sent, member, engine, change, confirm } = setUp();
    change(STARS.id, rating(4));
    vi.advanceTimersByTime(2_000);

    change(TEXT.id, comment('Typed while the save was out.'));
    change(SLIDER.id, rating(7));
    vi.advanceTimersByTime(4_000);

    expect(sent).toHaveLength(1);
    expect(member.value(TEXT.id)).toEqual(
      comment('Typed while the save was out.'),
    );
    expect(engine.state()).toBe('SAVING');

    confirm(sent[0]);
    vi.advanceTimersByTime(2_000);

    expect(sent).toHaveLength(2);
    expect(sent[1].request.members[0]).toEqual({
      assignmentId: ASSIGNMENT,
      saveCounter: 1,
      answers: [
        changeOf(TEXT.id, comment('Typed while the save was out.')),
        changeOf(SLIDER.id, rating(7)),
      ],
    });
  });

  it('a change made while a save was out is sent no later than 5 seconds after it was made', () => {
    const { sent, change, confirm } = setUp();
    change(STARS.id, rating(4));
    vi.advanceTimersByTime(2_000);
    change(SLIDER.id, rating(7));
    const madeAt = Date.now();
    vi.advanceTimersByTime(4_500);

    confirm(sent[0]);
    vi.advanceTimersByTime(500);

    expect(sent).toHaveLength(2);
    expect(sent[1].at - madeAt).toBeLessThanOrEqual(5_000);
  });

  it('with a change not yet confirmed the status is not "saved", and still gives the time of the last save', () => {
    const { sent, engine, change, confirm } = setUp();
    change(STARS.id, rating(4));
    vi.advanceTimersByTime(2_000);
    confirm(sent[0], AT_10_42);

    change(STARS.id, rating(5));

    expect(engine.status()).toMatchObject({
      state: 'SAVING',
      savedAt: AT_10_42,
    });
    vi.advanceTimersByTime(2_000);
    expect(engine.status()).toMatchObject({
      state: 'SAVING',
      savedAt: AT_10_42,
    });
    confirm(sent[1], AT_10_45);
    expect(engine.status()).toMatchObject({
      state: 'SAVED',
      savedAt: AT_10_45,
    });
  });

  it('a save that stored nothing gives no new time', () => {
    const { sent, engine, change, confirm } = setUp();
    change(STARS.id, rating(4));
    vi.advanceTimersByTime(2_000);
    confirm(sent[0], AT_10_42);
    change(NUMERIC.id, rating(11));
    vi.advanceTimersByTime(2_000);

    confirm(sent[1], null, [
      {
        assignmentId: ASSIGNMENT,
        questionId: NUMERIC.id,
        reason: 'RATING_NOT_ON_SCALE',
      },
    ]);

    expect(engine.lastSavedAt()).toBe(AT_10_42);
  });

  it('an answer changed back before the save was due sends nothing', () => {
    const { sent, engine, change } = setUp();

    change(STARS.id, rating(4));
    change(STARS.id, {
      numericValue: null,
      textValue: null,
      selectedOptionIds: null,
    });
    vi.advanceTimersByTime(5_000);

    expect(sent).toHaveLength(0);
    expect(engine.state()).toBe('IDLE');
  });

  it('a save that fails for a reason that may pass keeps everything and says "not saved"', () => {
    const { sent, member, engine, change, refusedForGood } = setUp();
    change(STARS.id, rating(4));
    change(TEXT.id, comment('Still here.'));
    vi.advanceTimersByTime(2_000);

    sent[0].answer.error(new NoAnswer());

    expect(engine.state()).toBe('RETRYING');
    expect(refusedForGood).not.toHaveBeenCalled();
    expect(engine.status()).toEqual({
      state: 'NOT_SAVED',
      savedAt: null,
      notSaved: 2,
      canTryAgain: true,
    });
    expect(member.value(TEXT.id)).toEqual(comment('Still here.'));
  });

  it('"Try again now" sends at once everything outstanding', () => {
    const { sent, engine, change, confirm } = setUp();
    change(STARS.id, rating(4));
    vi.advanceTimersByTime(2_000);
    sent[0].answer.error(brokenServer);

    engine.tryAgainNow();

    expect(sent).toHaveLength(2);
    expect(sent[1].request).toEqual(sent[0].request);
    confirm(sent[1]);
    expect(engine.status()).toMatchObject({ state: 'SAVED', notSaved: 0 });
  });

  it('after a failed save the next change sends everything outstanding', () => {
    const { sent, change } = setUp();
    change(STARS.id, rating(4));
    vi.advanceTimersByTime(2_000);
    sent[0].answer.error(brokenServer);

    change(NUMERIC.id, rating(8));
    vi.advanceTimersByTime(2_000);

    expect(sent).toHaveLength(2);
    expect(sent[1].request.members[0].answers).toEqual([
      changeOf(STARS.id, rating(4)),
      changeOf(NUMERIC.id, rating(8)),
    ]);
  });

  it('a refused answer is kept apart: nothing is sent again for the others, and the status says one answer is not saved', () => {
    const { sent, member, engine, change, confirm } = setUp();
    change(STARS.id, rating(4));
    change(NUMERIC.id, rating(11));
    change(TEXT.id, comment('Stored.'));
    vi.advanceTimersByTime(2_000);

    confirm(sent[0], AT_10_42, [
      {
        assignmentId: ASSIGNMENT,
        questionId: NUMERIC.id,
        reason: 'RATING_NOT_ON_SCALE',
      },
    ]);
    vi.advanceTimersByTime(60_000);

    expect(sent).toHaveLength(1);
    expect(member.refused().get(NUMERIC.id)).toBe('RATING_NOT_ON_SCALE');
    expect(engine.status()).toEqual({
      state: 'NOT_SAVED',
      savedAt: AT_10_42,
      notSaved: 1,
      canTryAgain: false,
    });
  });

  it('a refusal that will not pass stops the engine, which tells the form and sends nothing more', () => {
    const { sent, engine, change, refusedForGood } = setUp();
    change(STARS.id, rating(4));
    vi.advanceTimersByTime(2_000);

    sent[0].answer.error(cycleClosed);
    change(STARS.id, rating(5));
    engine.tryAgainNow();
    vi.advanceTimersByTime(60_000);

    expect(engine.state()).toBe('STOPPED');
    expect(refusedForGood).toHaveBeenCalledExactlyOnceWith(cycleClosed);
    expect(sent).toHaveLength(1);
    expect(engine.status()).toMatchObject({
      state: 'NOT_SAVED',
      canTryAgain: false,
    });
  });

  describe('finish(), before a submission', () => {
    it('sends what was changed one second ago at once, and resolves when the server has confirmed it', async () => {
      const { sent, engine, change, confirm } = setUp();
      change(TEXT.id, comment('Edited one second ago.'));
      vi.advanceTimersByTime(1_000);
      let finished = false;

      const finishing = engine.finish().then(() => (finished = true));

      expect(sent).toHaveLength(1);
      await Promise.resolve();
      expect(finished).toBe(false);
      confirm(sent[0]);
      await finishing;
      expect(finished).toBe(true);
    });

    it('resolves at once, and sends nothing, when nothing is unsent', async () => {
      const { sent, engine } = setUp();

      await expect(engine.finish()).resolves.toBeUndefined();
      expect(sent).toHaveLength(0);
    });

    it('waits for a save already out, then sends what changed meanwhile before it resolves', async () => {
      const { sent, engine, change, confirm } = setUp();
      change(STARS.id, rating(4));
      vi.advanceTimersByTime(2_000);
      change(TEXT.id, comment('Meanwhile.'));

      const finishing = engine.finish();
      expect(sent).toHaveLength(1);
      confirm(sent[0]);

      expect(sent).toHaveLength(2);
      expect(sent[1].request.members[0].answers).toEqual([
        changeOf(TEXT.id, comment('Meanwhile.')),
      ]);
      confirm(sent[1]);
      await expect(finishing).resolves.toBeUndefined();
    });

    it('rejects when the save fails, and every answer is still on the form', async () => {
      const { sent, member, engine, change } = setUp();
      change(TEXT.id, comment('Not lost.'));

      const finishing = engine.finish();
      sent[0].answer.error(brokenServer);

      await expect(finishing).rejects.toBe(brokenServer);
      expect(member.value(TEXT.id)).toEqual(comment('Not lost.'));
      expect(engine.state()).toBe('RETRYING');
    });

    it('rejects when the server refuses an answer, because not everything is saved', async () => {
      const { sent, engine, change, confirm } = setUp();
      change(NUMERIC.id, rating(11));

      const finishing = engine.finish();
      confirm(sent[0], null, [
        {
          assignmentId: ASSIGNMENT,
          questionId: NUMERIC.id,
          reason: 'RATING_NOT_ON_SCALE',
        },
      ]);

      await expect(finishing).rejects.toBeDefined();
    });
  });

  it('once stopped, a change sends nothing and a late answer changes nothing', () => {
    const { sent, engine, change, confirm, refusedForGood } = setUp();
    change(STARS.id, rating(4));
    vi.advanceTimersByTime(2_000);

    engine.stop();
    confirm(sent[0]);
    change(STARS.id, rating(5));
    vi.advanceTimersByTime(60_000);

    expect(engine.state()).toBe('STOPPED');
    expect(refusedForGood).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
  });

  it('writes nothing to local storage, session storage or the browser’s database', () => {
    const stored = vi.spyOn(Storage.prototype, 'setItem');
    const opened = vi.fn();
    vi.stubGlobal('indexedDB', { open: opened });
    const { sent, engine, change, confirm } = setUp();

    change(TEXT.id, comment('A colleague’s answer, on a shared computer.'));
    vi.advanceTimersByTime(2_000);
    sent[0].answer.error(new NoAnswer());
    engine.tryAgainNow();
    confirm(sent[1]);

    expect(stored).not.toHaveBeenCalled();
    expect(opened).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    stored.mockRestore();
  });
});
