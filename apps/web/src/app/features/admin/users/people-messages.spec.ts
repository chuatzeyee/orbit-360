import {
  ADM_ERROR_CODES,
  ERROR_STATUS,
  type ErrorCode,
} from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { explain } from './people-messages';

const ATTEMPT = 'The change could not be completed.';

function refused(code: ErrorCode, details?: unknown): ApiFailure {
  return new ApiFailure(
    ERROR_STATUS[code],
    code,
    'A sentence from the server, never shown for a code this feature words.',
    details,
    'req-7',
  );
}

describe('explain', () => {
  it('has words for every code of this feature and every account-rule code, and none is the server’s own sentence', () => {
    const codes: ErrorCode[] = [
      ...ADM_ERROR_CODES,
      'USERNAME_TAKEN',
      'ACCOUNT_NOT_MANAGEABLE',
      'OWN_ACCOUNT',
      'LAST_SUPER_ADMIN',
    ];

    for (const code of codes) {
      const { fields, notice } = explain(refused(code), ATTEMPT);
      const said = [...Object.values(fields), notice?.title, notice?.next]
        .filter(Boolean)
        .join(' ');

      expect(said, code).not.toBe('');
      expect(said, code).not.toContain('A sentence from the server');
      expect(said, code).not.toContain(code);
    }
  });

  it('puts an e-mail address that another person has beside the e-mail field', () => {
    expect(
      explain(refused('PERSON_EMAIL_TAKEN', { field: 'email' }), ATTEMPT),
    ).toEqual({
      fields: { email: 'Another person already has this e-mail address.' },
      notice: null,
    });
  });

  it('puts a username that is taken beside the username field', () => {
    expect(explain(refused('USERNAME_TAKEN'), ATTEMPT)).toEqual({
      fields: {
        username: 'This username is taken. Choose another.',
      },
      notice: null,
    });
  });

  it('puts a deactivated manager beside the manager field', () => {
    expect(
      explain(
        refused('PERSON_MANAGER_NOT_ACTIVE', { field: 'managerId' }),
        ATTEMPT,
      ).fields,
    ).toEqual({
      managerId:
        'This person is deactivated. Choose an active person.',
    });
  });

  it('names the chain of a loop: the manager chosen, whom they report to, and through whom', () => {
    expect(
      explain(
        refused('PERSON_MANAGER_LOOP', {
          chain: ['Ben Thorne', 'Aisha Redfern', 'Farah Inglis'],
        }),
        ATTEMPT,
      ).fields,
    ).toEqual({
      managerId:
        'Ben Thorne already reports to Farah Inglis through Aisha Redfern.',
    });
  });

  it('names a longer chain through everyone between', () => {
    expect(
      explain(
        refused('PERSON_MANAGER_LOOP', {
          chain: ['Ben Thorne', 'Chet Lyle', 'Aisha Redfern', 'Farah Inglis'],
        }),
        ATTEMPT,
      ).fields.managerId,
    ).toBe(
      'Ben Thorne already reports to Farah Inglis through Chet Lyle and Aisha Redfern.',
    );
  });

  it('names a direct report without a go-between', () => {
    expect(
      explain(
        refused('PERSON_MANAGER_LOOP', {
          chain: ['Aisha Redfern', 'Farah Inglis'],
        }),
        ATTEMPT,
      ).fields.managerId,
    ).toBe('Aisha Redfern already reports to Farah Inglis.');
  });

  it.each([[['Ben Thorne']], [[]], [undefined]])(
    'says that a person cannot manage themselves (chain %j)',
    (chain) => {
      expect(
        explain(refused('PERSON_MANAGER_LOOP', { chain }), ATTEMPT).fields
          .managerId,
      ).toBe('A person cannot manage themselves.');
    },
  );

  it.each([
    ['divisionId', 'Choose an active Division.'],
    ['branchId', 'Choose an active Branch of this Division.'],
    ['unitId', 'Choose an active Unit of this Branch.'],
  ] as const)(
    'puts a refused %s beside its own field',
    (field, sentence) => {
      expect(
        explain(refused('PERSON_ORG_NOT_VALID', { field }), ATTEMPT),
      ).toEqual({ fields: { [field]: sentence }, notice: null });
    },
  );

  it('says in plain words that a name or a code is taken, and that an entry in use cannot be removed', () => {
    expect(
      explain(refused('ORG_UNIT_TAKEN', { field: 'code' }), ATTEMPT).notice
        ?.title,
    ).toBe('Another entry here already has this code.');
    expect(explain(refused('ORG_UNIT_IN_USE'), ATTEMPT).notice).toEqual({
      title:
        'People or entries below it still use this entry, so it cannot be removed.',
      next: 'Retire it instead.',
    });
  });

  it('asks for the nine column names of the import file, and names what is missing', () => {
    expect(
      explain(
        refused('IMPORT_FILE_INVALID', {
          reason: 'HEADER_INVALID',
          missingColumns: ['division', 'branch', 'unit'],
          unexpectedColumns: ['department'],
        }),
        ATTEMPT,
      ).notice?.title,
    ).toBe(
      'The first line must hold the nine column names. It lacks division, branch and unit. Remove department. Separate values with commas.',
    );
  });

  it('says that someone else has changed the person, and what to do', () => {
    expect(explain(refused('PERSON_CHANGED'), ATTEMPT).notice).toEqual({
      title: 'Someone else changed this person while you were editing.',
      next: 'Your changes are still here. Check them against the values now recorded, then save again.',
    });
  });

  it('says who can manage an account the reader may not', () => {
    expect(explain(refused('ACCOUNT_NOT_MANAGEABLE'), ATTEMPT).notice).toEqual({
      title: 'Only a super administrator can manage this account.',
      next: 'Nothing has changed.',
    });
  });

  it('says that nobody does this to their own account', () => {
    expect(explain(refused('OWN_ACCOUNT'), ATTEMPT).notice?.title).toBe(
      'You cannot do this to your own account.',
    );
  });

  it('says in plain words which rule stood in the way of leaving no super administrator', () => {
    expect(explain(refused('LAST_SUPER_ADMIN'), ATTEMPT).notice).toEqual({
      title:
        'This would leave the organisation without an active super administrator.',
      next: 'Make another person a super administrator first.',
    });
  });

  it('hands on the server’s message for each field at fault, by its path', () => {
    expect(
      explain(
        refused('VALIDATION_FAILED', {
          fields: [
            { path: 'displayName', message: 'Enter a display name.' },
            {
              path: 'jobTitle',
              message: 'Use no more than 100 characters.',
            },
          ],
        }),
        ATTEMPT,
      ),
    ).toEqual({
      fields: {
        displayName: 'Enter a display name.',
        jobTitle: 'Use no more than 100 characters.',
      },
      notice: null,
    });
  });

  it('gives the general words where a validation failure names no field of the form', () => {
    const { fields, notice } = explain(
      refused('VALIDATION_FAILED', {
        fields: [{ path: 'expectedUpdatedAt', message: 'Not a moment.' }],
      }),
      ATTEMPT,
    );

    expect(fields).toEqual({});
    expect(notice?.title).toBe('The change could not be completed.');
    expect(notice?.next).toContain('req-7');
  });

  it('says how long to wait when too many were asked for', () => {
    expect(
      explain(refused('RATE_LIMITED', { retryAfterSeconds: 41.2 }), ATTEMPT)
        .notice,
    ).toEqual({
      title: 'Too many requests in a short time.',
      next: 'Wait 42 seconds, then try again.',
    });
    expect(
      explain(refused('RATE_LIMITED', { retryAfterSeconds: 1 }), ATTEMPT).notice
        ?.next,
    ).toBe('Wait 1 second, then try again.');
    expect(explain(refused('RATE_LIMITED'), ATTEMPT).notice?.next).toBe(
      'Wait a minute, then try again.',
    );
  });

  it('says that nothing changed when the reporting line was busy', () => {
    expect(explain(refused('SERVICE_UNAVAILABLE'), ATTEMPT).notice).toEqual({
      title: 'This could not be saved.',
      next: 'Nothing has changed. Try again.',
    });
  });

  it('says nothing at all when the session has ended: the dialog is its message', () => {
    expect(explain(refused('UNAUTHENTICATED'), ATTEMPT)).toEqual({
      fields: {},
      notice: null,
    });
  });

  it('says that the reader may not do this when the server forbids it', () => {
    expect(explain(refused('FORBIDDEN'), ATTEMPT).notice?.title).toBe(
      'You do not have permission to do this.',
    );
  });

  it('gives an unexpected failure its request identifier, and never the server’s sentence', () => {
    expect(explain(refused('INTERNAL_ERROR'), ATTEMPT).notice).toEqual({
      title: 'The change could not be completed.',
      next: 'Try again. If it keeps happening, quote this reference: req-7.',
    });
  });

  it('says that the server could not be reached when no answer arrived', () => {
    expect(explain(new NoAnswer(), ATTEMPT).notice).toEqual({
      title: 'The change could not be completed.',
      next: 'Orbit could not be reached. Check your connection and try again.',
    });
  });

  it('gives anything else the general words without a reference', () => {
    expect(explain(new Error('boom'), ATTEMPT).notice).toEqual({
      title: 'The change could not be completed.',
      next: 'Try again.',
    });
  });
});
