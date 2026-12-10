import { ApiFailure } from '../../../core/api/api-failure';
import {
  LOGO_REFUSED,
  POLICY_REFUSED,
  SITE_SETTINGS,
  siteSettingsWords,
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

describe('the words of the site settings in a workspace of the platform', () => {
  const words = siteSettingsWords(true);

  it('promise nothing of the shared sign-in page, nor of readers who are not signed in', () => {
    const said = [
      words.lede,
      words.companySub,
      words.policySub,
      words.emptyPreview,
    ].join(' ');
    expect(said).not.toMatch(/sign-in page|signed in or not|visitor/i);
    expect(words.policySub).toBe(
      'Members of this workspace can read it once they are signed in',
    );
  });

  it('are the demonstration’s everywhere else, and the demonstration’s own are unchanged', () => {
    const demonstration = siteSettingsWords(false);
    expect(words.title).toBe(demonstration.title);
    expect(demonstration.policySub).toBe('Anyone can read it, signed in or not');
    expect(SITE_SETTINGS).toBe(demonstration);
  });
});
