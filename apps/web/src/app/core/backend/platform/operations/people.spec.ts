import { Refusal } from '../../answers';
import type { Asked } from '../context';
import { createPerson, usernameFrom } from './people';

function asked(body: unknown, answers: (() => unknown)[]) {
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    calls.push({ name, body: JSON.parse(String(args['body'])) });
    return (answers.shift() ?? (() => ({ person: {} })))();
  };
  return { asked: { body, call } as unknown as Asked, calls };
}

const taken = () => {
  throw new Refusal('USERNAME_TAKEN', 'That username is already in use.');
};

describe('adding a person on the platform', () => {
  it('makes a username from the address as the database does for a list', () => {
    expect(usernameFrom('mira.castell@example.test')).toBe('mira.castell');
    expect(usernameFrom(' a+b@example.test ')).toBe('a-b');
    expect(usernameFrom('x@example.test')).toBe('x--');
    expect(usernameFrom(`${'a'.repeat(80)}@example.test`)).toHaveLength(64);
    expect(usernameFrom('mira@example.test', 1)).toBe('mira-2');
    expect(usernameFrom(`${'a'.repeat(80)}@example.test`, 2)).toHaveLength(64);
  });

  it('asks nobody for a username: one is made from the address where none is given', async () => {
    const { asked: request, calls } = asked(
      { username: '', displayName: 'Mira', email: 'mira@example.test', role: 'STAFF' },
      [],
    );
    await createPerson(request);
    expect(calls).toHaveLength(1);
    expect(calls[0].body['username']).toBe('mira');
  });

  it('keeps a username that is given', async () => {
    const { asked: request, calls } = asked(
      { username: 'm.castell', displayName: 'Mira', email: 'mira@example.test', role: 'STAFF' },
      [],
    );
    await createPerson(request);
    expect(calls[0].body['username']).toBe('m.castell');
  });

  it('puts a number after a made username that somebody already has, and gives up after six', async () => {
    const first = asked(
      { displayName: 'Mira', email: 'mira@example.test', role: 'STAFF' },
      [taken, taken],
    );
    await createPerson(first.asked);
    expect(first.calls.map((each) => each.body['username'])).toEqual([
      'mira',
      'mira-2',
      'mira-3',
    ]);

    const never = asked(
      { displayName: 'Mira', email: 'mira@example.test', role: 'STAFF' },
      Array.from({ length: 6 }, () => taken),
    );
    await expect(createPerson(never.asked)).rejects.toMatchObject({
      code: 'USERNAME_TAKEN',
    });
    expect(never.calls).toHaveLength(6);
  });

  it('passes any other refusal on at once', async () => {
    const { asked: request, calls } = asked(
      { displayName: 'Mira', email: 'mira@example.test', role: 'STAFF' },
      [
        () => {
          throw new Refusal('FORBIDDEN', 'No.');
        },
      ],
    );
    await expect(createPerson(request)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(calls).toHaveLength(1);
  });

  it('refuses a blank address before any call', async () => {
    const { asked: request, calls } = asked({ email: ' ' }, []);
    await expect(createPerson(request)).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    expect(calls).toHaveLength(0);
  });
});
