import {
  WORKSPACE_HOLDS,
  accountDeletionWords,
  cannotCreate,
  refusalWords,
} from './words';

describe('the words of the account pages', () => {
  it('says the same word for a cycle as the rest of Orbit does', () => {
    expect(WORKSPACE_HOLDS).toContain('8 cycles');
    expect(WORKSPACE_HOLDS).not.toMatch(/\bruns?\b/);
  });

  it('gives a plain sentence for a reason nobody foresaw', () => {
    expect(cannotCreate('SOMETHING_NEW')).toBe(
      'A workspace cannot be created with this account just now',
    );
  });

  describe('before an account is deleted', () => {
    it('says that a workspace holding nobody else goes too, and names the ones the person runs', () => {
      const words = accountDeletionWords([
        { name: 'Works', role: 'SUPER_ADMIN' },
        { name: 'Elsewhere', role: 'STAFF' },
        { name: 'Second', role: 'SUPER_ADMIN' },
      ]);
      expect(words.what).toBe(
        'Your sign-in is removed and you leave every workspace. Answers you have submitted stay in their results.',
      );
      expect(words.alsoDeleted).toBe(
        'A workspace with nobody else in it is deleted with everything it holds. You are a super administrator of Works and Second: download a copy first if you want to keep anything.',
      );
    });

    it('says nothing of deleted workspaces to somebody who runs none', () => {
      expect(
        accountDeletionWords([{ name: 'Elsewhere', role: 'STAFF' }]).alsoDeleted,
      ).toBeNull();
      expect(accountDeletionWords([]).alsoDeleted).toBeNull();
    });
  });

  describe('a refusal', () => {
    it('is said in the page’s words for the only super administrator, never the database’s', () => {
      expect(
        refusalWords('leave', {
          code: 'LAST_SUPER_ADMIN',
          message:
            'Another active super administrator who has accepted must exist first.',
        }),
      ).toBe(
        'You are the only super administrator here. Make someone else one first, or delete the workspace',
      );
      expect(
        refusalWords('deleteAccount', {
          code: 'LAST_SUPER_ADMIN',
          message: 'whatever',
        }),
      ).toBe(
        'You are the only super administrator of a workspace that has other people. Make someone else one first, or delete that workspace',
      );
    });

    it('falls back to the sentence given, and to a plain one where none is', () => {
      expect(refusalWords('copy', { code: 'CONFLICT', message: 'Said.' })).toBe(
        'Said.',
      );
      expect(refusalWords('copy', { code: 'CONFLICT', message: '' })).toBe(
        'That could not be done. Try again in a moment',
      );
    });
  });
});
