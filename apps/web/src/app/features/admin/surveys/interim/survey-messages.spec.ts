import type {
  ErrorCode,
  IsoDateTime,
  SurveyChangedDetails,
} from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../../core/api/api-failure';
import { PRIYA, VICTOR } from '../testing/survey.testing';
import { SURVEY_WORDS, messageFor } from './survey-messages';

const refused = (code: ErrorCode, details?: unknown, status = 409) =>
  new ApiFailure(
    status,
    code,
    'A sentence from the server.',
    details,
    'req-42',
  );

const changed = (
  extra: Partial<SurveyChangedDetails> = {},
): SurveyChangedDetails => ({
  changedBy: VICTOR,
  changedAt: '2026-11-26T06:30:00.000Z' as IsoDateTime, // 14:30 in product time
  status: 'DRAFT',
  hasDraft: true,
  latestVersionNumber: null,
  ...extra,
});

const said = (message: { title: string; next: string }) =>
  `${message.title} ${message.next}`.replace(/\u00a0/g, ' ').trim();

describe('messageFor', () => {
  describe('SURVEY_CHANGED, from its details', () => {
    it('a draft saved by someone: who and when, and that the person’s own changes are still on the page', () => {
      expect(
        said(
          messageFor(refused('SURVEY_CHANGED', changed()), 'SAVE', PRIYA.id),
        ),
      ).toBe(
        'Victor Marlow changed this draft on 26 Nov 2026, 14:30. Your changes are still on this page, not saved.',
      );
    });

    it('published meanwhile: by whom, as which version and when', () => {
      const details = changed({
        status: 'PUBLISHED',
        hasDraft: false,
        latestVersionNumber: 2,
      });

      expect(
        said(messageFor(refused('SURVEY_CHANGED', details), 'SAVE', PRIYA.id)),
      ).toBe(
        'Victor Marlow published this survey as version 2 on 26 Nov 2026, 14:30. Open it again to see the published version.',
      );
    });

    it('a draft already in progress, for a person who asked to start one', () => {
      const details = changed({
        status: 'PUBLISHED',
        hasDraft: true,
        latestVersionNumber: 1,
      });

      expect(
        said(
          messageFor(
            refused('SURVEY_CHANGED', details),
            'START_DRAFT',
            PRIYA.id,
          ),
        ),
      ).toBe(
        'A draft is already in progress. Open the draft to carry on.',
      );
    });

    it('archived meanwhile: by whom and when', () => {
      const details = changed({
        status: 'ARCHIVED',
        hasDraft: false,
        latestVersionNumber: 1,
      });

      expect(
        said(
          messageFor(refused('SURVEY_CHANGED', details), 'PUBLISH', PRIYA.id),
        ).startsWith(
          'Victor Marlow archived this survey on 26 Nov 2026, 14:30.',
        ),
      ).toBe(true);
    });

    it('says "You" where the latest change was the reader’s own, after a lost reply', () => {
      expect(
        messageFor(
          refused('SURVEY_CHANGED', changed({ changedBy: PRIYA })),
          'SAVE',
          PRIYA.id,
        ).title,
      ).toMatch(/^You changed this draft on /);
    });
  });

  it('SURVEY_TITLE_TAKEN belongs beside the title, and says what to do', () => {
    const message = messageFor(refused('SURVEY_TITLE_TAKEN'), 'SAVE', null);

    expect(said(message)).toBe(
      'Another survey already has this title. Choose a different title.',
    );
    expect(message.field).toBe('title');
  });

  it('SURVEY_NO_DRAFT says what the survey’s state needs instead', () => {
    expect(
      said(
        messageFor(
          refused('SURVEY_NO_DRAFT', { status: 'PUBLISHED' }),
          'SAVE',
          null,
        ),
      ),
    ).toBe(
      'This survey is published and has no draft. Start a new draft to change it.',
    );
    expect(
      said(
        messageFor(
          refused('SURVEY_NO_DRAFT', { status: 'ARCHIVED' }),
          'SAVE',
          null,
        ),
      ),
    ).toBe('This survey is archived. Restore it before changing it.');
  });

  it('SURVEY_DRAFT_UNCHANGED names the version the draft is identical to', () => {
    expect(
      said(
        messageFor(
          refused('SURVEY_DRAFT_UNCHANGED', { versionNumber: 3 }),
          'PUBLISH',
          null,
        ),
      ),
    ).toBe(
      'Nothing has changed since version 3. Change the draft, or discard it.',
    );
  });

  it('SURVEY_VERSION_UNREADABLE gives the reference to quote and nothing of the version', () => {
    expect(
      said(
        messageFor(
          refused('SURVEY_VERSION_UNREADABLE', undefined, 500),
          'LOAD',
          null,
        ),
      ),
    ).toBe(
      'This version cannot be shown. If you report it, quote this reference: req-42.',
    );
  });

  it('NOT_FOUND during a save says that the survey no longer exists', () => {
    expect(
      messageFor(refused('NOT_FOUND', undefined, 404), 'SAVE', null).title,
    ).toBe('This survey no longer exists, so the draft was not saved.');
    expect(
      messageFor(refused('NOT_FOUND', undefined, 404), 'LOAD', null).title,
    ).toBe('This survey no longer exists.');
  });

  it('an unexpected failure of a publication says the survey was not published, with the reference', () => {
    expect(
      said(
        messageFor(refused('INTERNAL_ERROR', undefined, 500), 'PUBLISH', null),
      ),
    ).toBe(
      'The survey was not published. Try again. If it keeps happening, quote this reference: req-42.',
    );
  });

  it('an unexpected failure of the list says the surveys could not be loaded', () => {
    expect(
      messageFor(refused('SERVICE_UNAVAILABLE', undefined, 503), 'LIST', null)
        .title,
    ).toBe('The surveys could not be loaded.');
  });

  it('no answer at all says the service could not be reached and what to do', () => {
    expect(said(messageFor(new NoAnswer(), 'SAVE', null))).toBe(
      'Orbit 360 could not be reached, so the draft was not saved. Check your connection and try again.',
    );
  });

  it('RATE_LIMITED says how long to wait', () => {
    expect(
      said(
        messageFor(
          refused('RATE_LIMITED', { retryAfterSeconds: 12 }, 429),
          'SAVE',
          null,
        ),
      ),
    ).toBe('Too many requests. Try again in 12 seconds.');
  });

  it('PAYLOAD_TOO_LARGE and VALIDATION_FAILED say what to do with the draft', () => {
    expect(
      said(
        messageFor(
          refused('PAYLOAD_TOO_LARGE', { limitBytes: 2_097_152 }, 413),
          'SAVE',
          null,
        ),
      ),
    ).toBe(
      'This survey is too large to save. Shorten some text or remove questions.',
    );
    expect(
      said(
        messageFor(
          refused('VALIDATION_FAILED', { fields: [] }, 400),
          'SAVE',
          null,
        ),
      ),
    ).toBe('The draft was not saved. Fix the fields marked.');
  });

  describe('pictures', () => {
    it('says why a file was refused, from its reason', () => {
      const words = (reason: string) =>
        said(messageFor(refused('SURVEY_IMAGE_NOT_ACCEPTED', { reason }, 422), 'PICTURE', null));

      expect(words('TYPE_NOT_ACCEPTED')).toBe(
        'This file is not a PNG, JPEG, GIF or WebP picture. Choose a picture of one of those types.',
      );
      expect(words('TOO_LARGE')).toBe('This picture is larger than 5 MB. Choose a picture of 5 MB or less.');
      expect(words('NOT_READABLE')).toBe(
        'This picture could not be read. Save it again from an image editor, then add it.',
      );
      expect(words('TOO_MANY')).toBe('This item already has 30 pictures. Remove one before adding another.');
    });

    it('an item the server does not know, and an order out of date', () => {
      expect(said(messageFor(refused('SURVEY_IMAGE_ITEM_UNKNOWN', undefined, 422), 'PICTURE', null))).toBe(
        'This section or question is not saved in the survey. Save the draft, then add the picture again.',
      );
      expect(said(messageFor(refused('SURVEY_IMAGE_ORDER_OUT_OF_DATE'), 'PICTURE', null))).toBe(
        'Someone else changed these pictures. The pictures have been loaded again. Make your change again.',
      );
    });

    it('a picture gone, a body too large and a field refused, in a picture’s words', () => {
      expect(said(messageFor(refused('NOT_FOUND', undefined, 404), 'PICTURE', null))).toBe(
        'This picture no longer exists. The pictures have been loaded again.',
      );
      expect(said(messageFor(refused('PAYLOAD_TOO_LARGE', undefined, 413), 'PICTURE', null))).toBe(
        'This picture is larger than 5 MB. Choose a picture of 5 MB or less.',
      );
      expect(said(messageFor(refused('VALIDATION_FAILED', undefined, 400), 'PICTURE', null))).toBe(
        'The picture was not saved. Check its alternative text and caption.',
      );
    });
  });

  it('never shows the server’s own sentence, whatever the code', () => {
    for (const code of Object.keys(SURVEY_WORDS) as ErrorCode[]) {
      expect(said(messageFor(refused(code), 'SAVE', null))).not.toContain(
        'A sentence from the server',
      );
    }
    expect(
      said(messageFor(refused('USERNAME_TAKEN'), 'SAVE', null)),
    ).not.toContain('A sentence from the server');
    expect(messageFor(new Error('anything else'), 'SAVE', null).title).toBe(
      'The draft was not saved.',
    );
  });

  it('a code of this feature or of the platform with no message fails the type-check', () => {
    // @ts-expect-error the map must hold every code: one left out does not compile.
    const incomplete: typeof SURVEY_WORDS = {
      SURVEY_CHANGED: SURVEY_WORDS.SURVEY_CHANGED,
    };

    expect(incomplete).toBeDefined();
  });
});
