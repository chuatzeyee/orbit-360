import { coachAnswerFrom, coachRefusalFrom, coachReplyFrom } from './coach-answer';

const REPLY = {
  text: 'A gap is a difference in view.',
  figures: [
    { questionId: 'q1', group: 'PEER', question: 'Listens', mean: 3.2, count: 4, own: 4 },
  ],
  quotes: [{ questionId: 'q2', group: 'MANAGER', text: 'Say why.' }],
  ask: 'Which surprises you?',
  fixed: null,
};
const ANSWER = { kind: 'REPLY', said: 'Why the gap?', reply: REPLY, signature: 'm.1.0.abc', partial: false };

describe('what the function answered, read as the contract and as nothing else', () => {
  it('reads a reply and an answer whole', () => {
    expect(coachReplyFrom(REPLY)).toEqual(REPLY);
    expect(coachAnswerFrom(ANSWER)).toEqual(ANSWER);
  });

  it('keeps nothing the contract has no place for', () => {
    const read = coachAnswerFrom({ ...ANSWER, html: '<b>x</b>', reply: { ...REPLY, model: 'x' } });
    expect(read).toEqual(ANSWER);
  });

  it('takes a figure that names a question and leaves the number to the page', () => {
    const read = coachReplyFrom({
      ...REPLY,
      figures: [{ questionId: 'q1', group: 'PEER', question: 'Listens', mean: null, count: null, own: null }],
    });
    expect(read?.figures[0]).toMatchObject({ mean: null, count: null, own: null });
  });

  it.each([
    ['nothing', null],
    ['text', 'hello'],
    ['a reply with no text', { ...REPLY, text: 7 }],
    ['a reply too long to be the coach’s', { ...REPLY, text: 'x'.repeat(2001) }],
    ['a quote of a group there is none of', { ...REPLY, quotes: [{ questionId: 'q', group: 'BOARD', text: 't' }] }],
    ['more quotes than a reply holds', { ...REPLY, quotes: Array(4).fill(REPLY.quotes[0]) }],
    ['more figures than a reply holds', { ...REPLY, figures: Array(5).fill(REPLY.figures[0]) }],
    ['a fixed kind there is none of', { ...REPLY, fixed: 'OTHER' }],
    ['a question that is not text', { ...REPLY, ask: 5 }],
  ])('treats %s as no reply', (_name, value) => {
    expect(coachReplyFrom(value)).toBeNull();
  });

  it.each([
    ['no signature', { ...ANSWER, signature: '' }],
    ['no reader’s turn', { ...ANSWER, said: undefined }],
    ['a kind there is none of', { ...ANSWER, kind: 'STREAM' }],
    ['a fixed answer that names no fixed text', { ...ANSWER, kind: 'FIXED' }],
    ['a reply of the model that claims a fixed text', { ...ANSWER, reply: { ...REPLY, fixed: 'WORTH' } }],
  ])('treats %s as no answer', (_name, value) => {
    expect(coachAnswerFrom(value)).toBeNull();
  });

  it('reads a refusal by its code and keeps no other word of the body', () => {
    expect(coachRefusalFrom(429, { code: 'COACH_LIMIT_PERSON', message: 'provider said x' })).toEqual({
      kind: 'REFUSED',
      code: 'COACH_LIMIT_PERSON',
    });
  });

  it('reads how long to wait when busy, within reason', () => {
    expect(coachRefusalFrom(429, { code: 'COACH_BUSY', retryAfterSeconds: 12.2 })).toEqual({
      kind: 'REFUSED',
      code: 'COACH_BUSY',
      retryAfterSeconds: 13,
    });
    expect(coachRefusalFrom(429, { code: 'COACH_BUSY', retryAfterSeconds: 9000 }).retryAfterSeconds).toBe(60);
  });

  it.each([
    [500, { code: 'COACH_LIMIT_PERSON' }],
    [429, { code: 'RATE_LIMITED' }],
    [502, '<html>'],
    [401, { code: 'UNAUTHENTICATED' }],
  ])('a status %i it does not know is "cannot answer right now"', (status, body) => {
    expect(coachRefusalFrom(status, body)).toEqual({ kind: 'REFUSED', code: 'COACH_UNAVAILABLE' });
  });
});
