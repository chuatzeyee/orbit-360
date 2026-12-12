import {
  NO_STRUCTURE,
  type IsoDateTime,
  type RichTextDocument,
} from '@orbit360/contract';
import {
  applySiteSettingsChange,
  changedFields,
  checkSiteSettingsUpdate,
  isCurrent,
  type SiteSettingsChange,
  type StoredSiteSettings,
} from './site-settings-change';

const words = (text: string): RichTextDocument => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});
const EMPTY: RichTextDocument = { type: 'doc', content: [] };
const SVG = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>')}`;
const BEFORE = '2026-01-01T00:00:00.000Z' as IsoDateTime;
const AT = '2026-12-10T02:00:00.000Z' as IsoDateTime;

const body = (over: Record<string, unknown> = {}) => ({
  companyName: '  Larkfield Works  ',
  logo: null,
  copyrightLine: ' Larkfield Works, an invented company ',
  privacyPolicy: words('An example.'),
  termsOfUse: EMPTY,
  editCounter: 0,
  ...over,
});

const STORED: StoredSiteSettings = {
  companyName: 'Larkfield Works',
  logo: null,
  copyrightLine: '',
  privacyPolicy: { content: words('An example.'), updatedAt: BEFORE },
  termsOfUse: { content: EMPTY, updatedAt: null },
  structure: NO_STRUCTURE,
  editCounter: 4,
  updatedAt: BEFORE,
};

const changeOf = (over: Record<string, unknown> = {}): SiteSettingsChange => {
  const checked = checkSiteSettingsUpdate(body({ editCounter: 4, ...over }));
  if (checked.kind !== 'OK') {
    throw new Error(`Refused: ${checked.kind}`);
  }
  return checked.change;
};

describe('a change of the site settings', () => {
  it('is accepted whole, its two lines trimmed', () => {
    expect(checkSiteSettingsUpdate(body())).toEqual({
      kind: 'OK',
      change: {
        companyName: 'Larkfield Works',
        logo: null,
        copyrightLine: 'Larkfield Works, an invented company',
        privacyPolicy: words('An example.'),
        termsOfUse: EMPTY,
        editCounter: 0,
      },
    });
  });

  it('accepts an empty copyright line and a logo', () => {
    const checked = checkSiteSettingsUpdate(
      body({ copyrightLine: '', logo: { dataUrl: SVG } }),
    );
    expect(checked).toMatchObject({
      kind: 'OK',
      change: {
        copyrightLine: '',
        logo: { mediaType: 'image/svg+xml', dataUrl: SVG },
      },
    });
  });

  it.each([null, 'text', [], 7])('refuses %j as a body', (value) => {
    expect(checkSiteSettingsUpdate(value)).toMatchObject({ kind: 'INVALID' });
  });

  it.each([
    ['companyName', '', 'Enter a name.'],
    ['companyName', '   ', 'Enter a name.'],
    ['companyName', 7, 'Must be text.'],
    ['companyName', 'a'.repeat(81), 'Must be 80 characters or fewer.'],
    ['companyName', 'Two\nlines', 'Must be one line, without line breaks.'],
    ['copyrightLine', 'a'.repeat(201), 'Must be 200 characters or fewer.'],
    [
      'copyrightLine',
      'Two\u2028lines',
      'Must be one line, without line breaks.',
    ],
    ['copyrightLine', null, 'Must be text.'],
    ['editCounter', -1, 'Must be a whole number, 0 or more.'],
    ['editCounter', 1.5, 'Must be a whole number, 0 or more.'],
    ['editCounter', '1', 'Must be a whole number, 0 or more.'],
    [
      'logo',
      'data:image/png;base64,AAAA',
      'Must be null, or an object holding dataUrl.',
    ],
    ['logo', {}, 'Must be null, or an object holding dataUrl.'],
    [
      'logo',
      { dataUrl: SVG, alt: 'x' },
      'Must be null, or an object holding dataUrl.',
    ],
    ['privacyPolicy', undefined, 'Must be a document.'],
    ['termsOfUse', undefined, 'Must be a document.'],
  ])('refuses %s as %j', (path, value, message) => {
    expect(checkSiteSettingsUpdate(body({ [path]: value }))).toEqual({
      kind: 'INVALID',
      fields: [{ path, message }],
    });
  });

  it('accepts a line of exactly the greatest length', () => {
    expect(
      checkSiteSettingsUpdate(body({ companyName: 'a'.repeat(80) })).kind,
    ).toBe('OK');
    expect(
      checkSiteSettingsUpdate(body({ copyrightLine: 'a'.repeat(200) })).kind,
    ).toBe('OK');
  });

  it('refuses a field it does not know, and names every fault at once', () => {
    expect(
      checkSiteSettingsUpdate(body({ companyName: '', theme: 'dark' })),
    ).toEqual({
      kind: 'INVALID',
      fields: [
        { path: 'theme', message: 'This operation takes no such field.' },
        { path: 'companyName', message: 'Enter a name.' },
      ],
    });
  });

  it('refuses a logo that is not acceptable, saying why', () => {
    const script = `data:image/svg+xml;base64,${btoa('<svg><script>x</script></svg>')}`;
    expect(
      checkSiteSettingsUpdate(body({ logo: { dataUrl: script } })),
    ).toEqual({
      kind: 'LOGO',
      reason: 'UNSAFE',
    });
    expect(checkSiteSettingsUpdate(body({ logo: { dataUrl: 7 } }))).toEqual({
      kind: 'LOGO',
      reason: 'UNREADABLE',
    });
  });

  it('refuses a policy that is not formatted text, saying which and where', () => {
    const link = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'x',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
          ],
        },
      ],
    };
    expect(checkSiteSettingsUpdate(body({ termsOfUse: link }))).toEqual({
      kind: 'POLICY',
      policy: 'termsOfUse',
      reason: 'LINK',
      path: 'content.0.content.0.marks.0.attrs.href',
    });
    expect(
      checkSiteSettingsUpdate(body({ privacyPolicy: '<p>Hello</p>' })),
    ).toEqual({
      kind: 'POLICY',
      policy: 'privacyPolicy',
      reason: 'SHAPE',
      path: '',
    });
  });
});

describe('the settings a change leaves', () => {
  it('knows a change read from the settings as they stand', () => {
    expect(isCurrent(STORED, changeOf())).toBe(true);
    expect(isCurrent(STORED, changeOf({ editCounter: 3 }))).toBe(false);
  });

  it('moves one counter on and keeps the date of a policy whose words did not change', () => {
    const after = applySiteSettingsChange(
      STORED,
      changeOf({ companyName: 'Larkfield', termsOfUse: words('New terms.') }),
      AT,
    );
    expect(after).toEqual({
      companyName: 'Larkfield',
      logo: null,
      copyrightLine: 'Larkfield Works, an invented company',
      privacyPolicy: { content: words('An example.'), updatedAt: BEFORE },
      termsOfUse: { content: words('New terms.'), updatedAt: AT },
      structure: NO_STRUCTURE,
      editCounter: 5,
      updatedAt: AT,
    });
    expect(STORED.editCounter).toBe(4);
  });

  it('dates a policy that is emptied', () => {
    const after = applySiteSettingsChange(
      STORED,
      changeOf({ privacyPolicy: EMPTY }),
      AT,
    );
    expect(after.privacyPolicy).toEqual({ content: EMPTY, updatedAt: AT });
  });

  it('names what a change alters, and never its words', () => {
    expect(changedFields(STORED, changeOf({ copyrightLine: '' }))).toEqual([]);
    expect(
      changedFields(
        STORED,
        changeOf({
          companyName: 'Larkfield',
          logo: { dataUrl: SVG },
          privacyPolicy: EMPTY,
          termsOfUse: words('New.'),
        }),
      ),
    ).toEqual([
      'companyName',
      'logo',
      'copyrightLine',
      'privacyPolicy',
      'termsOfUse',
    ]);
  });
});
