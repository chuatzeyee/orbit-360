import { ApiFailure } from '../../../core/api/api-failure';
import {
  LOGO_REFUSED,
  POLICY_REFUSED,
  SITE_SETTINGS,
  explainSettings,
} from './site-settings-words';

const refused = (code: string, details?: unknown) =>
  new ApiFailure(422, code as never, 'Refused.', details, 'request-1');

describe('a refused save of the site settings, in the page’s words', () => {
  it('knows settings changed by somebody else', () => {
    expect(
      explainSettings(refused('SITE_SETTINGS_STALE', { editCounter: 2 })),
    ).toEqual({
      fields: {},
      stale: true,
    });
  });

  it.each(['UNREADABLE', 'KIND', 'TOO_LARGE', 'UNSAFE'] as const)(
    'says beside the logo why it was refused as %s',
    (reason) => {
      expect(
        explainSettings(refused('SITE_LOGO_NOT_ACCEPTED', { reason })),
      ).toEqual({
        fields: { logo: LOGO_REFUSED[reason] },
        stale: false,
      });
    },
  );

  it.each(['SHAPE', 'LINK', 'TOO_LONG'] as const)(
    'says beside the policy why it was refused as %s',
    (reason) => {
      expect(
        explainSettings(
          refused('SITE_POLICY_NOT_ACCEPTED', {
            policy: 'privacyPolicy',
            reason,
            path: '',
          }),
        ),
      ).toEqual({
        fields: { privacyPolicy: POLICY_REFUSED[reason] },
        stale: false,
      });
    },
  );

  it('puts a fault of a field beside it, and leaves out a field the form does not have', () => {
    expect(
      explainSettings(
        refused('VALIDATION_FAILED', {
          fields: [
            { path: 'companyName', message: 'Enter a name.' },
            {
              path: 'editCounter',
              message: 'Must be a whole number, 0 or more.',
            },
          ],
        }),
      ),
    ).toEqual({ fields: { companyName: 'Enter a name.' }, stale: false });
  });

  it('names no field for anything else', () => {
    expect(explainSettings(new Error('offline'))).toEqual({
      fields: {},
      stale: false,
    });
    expect(explainSettings(refused('FORBIDDEN'))).toEqual({
      fields: {},
      stale: false,
    });
  });

  it('writes no label line with a full stop, and no dash for punctuation', () => {
    const labels = [
      SITE_SETTINGS.title,
      SITE_SETTINGS.company,
      SITE_SETTINGS.companySub,
      SITE_SETTINGS.name,
      SITE_SETTINGS.logo,
      SITE_SETTINGS.copyright,
      SITE_SETTINGS.copyrightSub,
      SITE_SETTINGS.policySub,
      SITE_SETTINGS.save,
      SITE_SETTINGS.discard,
    ];
    for (const label of labels) {
      expect(label.endsWith('.')).toBe(false);
    }
    const every = [
      ...Object.values(SITE_SETTINGS),
      ...Object.values(LOGO_REFUSED),
      ...Object.values(POLICY_REFUSED),
    ].join(' ');
    expect(every).not.toMatch(/[\u2013\u2014\u00b7]/);
  });
});

describe('the words of the site settings', () => {
  it('speak of the organisation and its members, and promise nothing of the shared sign-in page nor of readers who are not signed in', () => {
    const said = [
      SITE_SETTINGS.lede,
      SITE_SETTINGS.companySub,
      SITE_SETTINGS.policySub,
      SITE_SETTINGS.emptyPreview,
    ].join(' ');
    expect(said).not.toMatch(/sign-in page|signed in or not|visitor|company/i);
    expect(SITE_SETTINGS.name).toBe('Organisation name');
    expect(SITE_SETTINGS.policySub).toBe(
      'Members of your organisation can read it once they are signed in',
    );
  });
});
