import type { Answer, AssignmentId } from '@orbit360/contract';
import {
  NUMERIC,
  OPTION,
  SEVERAL,
  STARS,
  TEXT,
} from '../testing/version.fixture';
import { NO_ANSWER, changeOf, comment, options, rating } from './answers';
import { MemberAnswers } from './member-answers';

const ASSIGNMENT = 'd0000000-0000-4000-8000-000000000001' as AssignmentId;

const STORED: readonly Answer[] = [
  {
    questionId: STARS.id,
    numericValue: 4,
    textValue: null,
    selectedOptionIds: null,
  },
  {
    questionId: SEVERAL.id,
    numericValue: null,
    textValue: null,
    selectedOptionIds: [OPTION.D, OPTION.F],
  },
];

function aMember(stored: readonly Answer[] = STORED) {
  return new MemberAnswers(ASSIGNMENT, stored, 6, 'IN_PROGRESS');
}

describe('MemberAnswers: one assignment’s answers in the page', () => {
  it('holds every stored answer in its place, with the counter and the status', () => {
    const member = aMember();

    expect(member.value(STARS.id)).toEqual(rating(4));
    expect(member.value(SEVERAL.id)).toEqual(options([OPTION.D, OPTION.F]));
    expect(member.saveCounter()).toBe(6);
    expect(member.status()).toBe('IN_PROGRESS');
    expect(member.unsent()).toEqual([]);
  });

  it('a question the server sent no answer for holds NO_ANSWER, never a placeholder', () => {
    const member = aMember();

    expect(member.value(NUMERIC.id)).toBe(NO_ANSWER);
    expect(member.value(TEXT.id)).toBe(NO_ANSWER);
  });

  it('unsent is exactly what differs from the confirmed value', () => {
    const member = aMember();

    member.set(NUMERIC.id, rating(8));

    expect(member.unsent()).toEqual([changeOf(NUMERIC.id, rating(8))]);
  });

  it('an answer changed back to what the server holds is no longer unsent', () => {
    const member = aMember();

    member.set(STARS.id, rating(2));
    member.set(STARS.id, rating(4));

    expect(member.unsent()).toEqual([]);
  });

  it('a cleared answer is stated as no answer', () => {
    const member = aMember();

    member.set(STARS.id, NO_ANSWER);

    expect(member.value(STARS.id)).toBe(NO_ANSWER);
    expect(member.unsent()).toEqual([changeOf(STARS.id, NO_ANSWER)]);
  });

  it('a confirmed save leaves what was changed meanwhile unsent', () => {
    const member = aMember();
    member.set(NUMERIC.id, rating(8));
    const sent = member.unsent();
    member.set(TEXT.id, comment('Typed while the save was out.'));
    member.set(NUMERIC.id, rating(9));

    member.confirm(sent, { status: 'IN_PROGRESS', saveCounter: 7 }, []);

    expect(member.saveCounter()).toBe(7);
    expect(member.unsent()).toEqual([
      changeOf(NUMERIC.id, rating(9)),
      changeOf(TEXT.id, comment('Typed while the save was out.')),
    ]);
  });

  it('takes the status the server gives with a confirmed save', () => {
    const member = new MemberAnswers(ASSIGNMENT, [], 0, 'PENDING');
    member.set(STARS.id, rating(3));

    member.confirm(
      member.unsent(),
      { status: 'IN_PROGRESS', saveCounter: 1 },
      [],
    );

    expect(member.status()).toBe('IN_PROGRESS');
    expect(member.unsent()).toEqual([]);
  });

  it('a refused answer stays on screen, is not sent again as it stands, and is named with its reason', () => {
    const member = aMember();
    member.set(NUMERIC.id, rating(8));
    member.set(TEXT.id, comment('Kept.'));

    member.confirm(member.unsent(), { status: 'IN_PROGRESS', saveCounter: 7 }, [
      { questionId: NUMERIC.id, reason: 'RATING_NOT_ON_SCALE' },
    ]);

    expect(member.value(NUMERIC.id)).toEqual(rating(8));
    expect(member.unsent()).toEqual([]);
    expect([...member.refused()]).toEqual([
      [NUMERIC.id, 'RATING_NOT_ON_SCALE'],
    ]);
  });

  it('a refused answer is sent again once the rater has changed it', () => {
    const member = aMember();
    member.set(NUMERIC.id, rating(8));
    member.confirm(member.unsent(), { status: 'IN_PROGRESS', saveCounter: 6 }, [
      { questionId: NUMERIC.id, reason: 'RATING_NOT_ON_SCALE' },
    ]);

    member.set(NUMERIC.id, rating(7));

    expect(member.unsent()).toEqual([changeOf(NUMERIC.id, rating(7))]);
    expect(member.refused().size).toBe(0);
  });
});
