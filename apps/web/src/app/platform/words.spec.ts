import {
  CANNOT_CREATE,
  LOGO_WORDS,
  SLUG_WORDS,
  accountDeletionWords,
  cannotCreate,
  refusalWords,
} from './words';

describe('the words of the account pages', () => {
  it('says of a logo what is wrong in one line with no full stop at its end, and no dash', () => {
    for (const words of Object.values(LOGO_WORDS)) {
      expect(words).not.toMatch(/\.$|[\u2013\u2014\u00b7]/);
    }
    expect(LOGO_WORDS.UNSAVED).toBe('The logo was not saved. Choose it again');
  });

  it('gives a plain sentence for a reason nobody foresaw', () => {
    expect(cannotCreate('SOMETHING_NEW')).toBe(
      'An organisation cannot be registered with this account just now',
    );
  });

  it('has a sentence for every refusal of registration, the new one and the one it replaced alike, none ending in a full stop', () => {
    for (const reason of [
      'LISTED_ONLY',
      'PREVIEW_ONLY',
      'PLATFORM_FULL',
      'QUOTA_EXCEEDED',
      'EMAIL_NOT_VERIFIED',
      'ACCOUNT_BLOCKED',
    ]) {
      expect(cannotCreate(reason)).toBe(CANNOT_CREATE[reason]);
      expect(cannotCreate(reason)).not.toMatch(/\.$|workspace/);
    }
  });

  it('says of an address why it cannot be had, each in its own words', () => {
    expect(new Set(Object.values(SLUG_WORDS)).size).toBe(
      Object.keys(SLUG_WORDS).length,
    );
    expect(SLUG_WORDS.SHAPE).toContain('3 to 32');
  });

  describe('before an account is deleted', () => {
    it('says that an organisation holding nobody else goes too, and names the ones the person runs', () => {
      const words = accountDeletionWords([
        { name: 'Works', role: 'SUPER_ADMIN' },
        { name: 'Elsewhere', role: 'STAFF' },
        { name: 'Second', role: 'SUPER_ADMIN' },
      ]);
      expect(words.what).toBe(
        'Your sign-in is removed and you leave every organisation. Answers you have submitted stay in their results.',
      );
      expect(words.alsoDeleted).toBe(
        'An organisation with nobody else in it is deleted with everything it holds. You are a super administrator of Works and Second: download a copy first if you want to keep anything.',
      );
    });

    it('says nothing of deleted organisations to somebody who runs none', () => {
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
        'You are the only super administrator here. Make someone else one first, or delete the organisation',
      );
      expect(
        refusalWords('deleteAccount', {
          code: 'LAST_SUPER_ADMIN',
          message: 'whatever',
        }),
      ).toBe(
        'You are the only super administrator of an organisation that has other people. Make someone else one first, or delete that organisation',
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
