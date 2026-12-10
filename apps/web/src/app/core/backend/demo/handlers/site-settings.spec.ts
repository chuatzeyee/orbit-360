import type { RichTextDocument, SiteSettings } from '@orbit360/contract';
import { siteSettingsRichText } from '@orbit360/engine';
import { NOW, harness, type Harness } from '../testing/harness';

const ADDRESS = '/site-settings';
const LATER = new Date('2026-12-11T03:00:00.000Z');

const words = (text: string): RichTextDocument => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const svgAddress = (svg: string): string =>
  `data:image/svg+xml;base64,${btoa(svg)}`;
const CIRCLE = svgAddress(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>',
);

/** The body that changes nothing, from the settings as they are read. */
function bodyOf(demo: Harness, over: Record<string, unknown> = {}) {
  const now = demo.get<SiteSettings>(ADDRESS).data;
  return {
    companyName: now.companyName,
    logo: now.logo && { dataUrl: now.logo.dataUrl },
    copyrightLine: now.copyrightLine,
    privacyPolicy: now.privacyPolicy.content,
    termsOfUse: now.termsOfUse.content,
    editCounter: now.editCounter,
    ...over,
  };
}

describe('reading the site settings', () => {
  it('gives anyone the settings, signed in or not', () => {
    const signedOut = harness().get<SiteSettings>(ADDRESS);
    expect(signedOut.status).toBe(200);
    expect(harness().as('kofi').get<SiteSettings>(ADDRESS).data).toEqual(
      signedOut.data,
    );
  });

  it('begins with an invented company, the product’s own mark, a copyright line and two example policies', () => {
    const { data } = harness().get<SiteSettings>(ADDRESS);
    expect(data.companyName).toBe('Larkfield Works');
    expect(data.logo).toBeNull();
    expect(data.copyrightLine).toContain('Larkfield Works');
    expect(data.copyrightLine.length).toBeLessThanOrEqual(200);
    expect(data.editCounter).toBe(0);
    for (const policy of [data.privacyPolicy, data.termsOfUse]) {
      expect(siteSettingsRichText.checkRichText(policy.content)).toEqual({
        ok: true,
        document: policy.content,
      });
      expect(siteSettingsRichText.plainTextOf(policy.content)).toContain(
        'example',
      );
      expect(policy.updatedAt).not.toBeNull();
      expect(new Date(policy.updatedAt as string) < NOW).toBe(true);
    }
  });
});

describe('changing the site settings', () => {
  it('is for a super administrator alone', () => {
    const demo = harness();
    const body = bodyOf(demo);
    expect(demo.put(ADDRESS, body).error?.code).toBe('UNAUTHENTICATED');
    expect(demo.as('priya').put(ADDRESS, body).error?.code).toBe('FORBIDDEN');
    expect(demo.as('kofi').put(ADDRESS, body).error?.code).toBe('FORBIDDEN');
    expect(demo.as('morgan').put(ADDRESS, body).status).toBe(200);
  });

  it('keeps the name, the logo, the line and the policies, and every reader then reads them', () => {
    const demo = harness().as('morgan').at(LATER);
    const { status, data } = demo.put<SiteSettings>(
      ADDRESS,
      bodyOf(demo, {
        companyName: '  Harbour and Finch  ',
        logo: { dataUrl: CIRCLE },
        copyrightLine: '',
        termsOfUse: words('New terms.'),
      }),
    );
    expect(status).toBe(200);
    expect(data).toMatchObject({
      companyName: 'Harbour and Finch',
      logo: { mediaType: 'image/svg+xml', dataUrl: CIRCLE },
      copyrightLine: '',
      termsOfUse: {
        content: words('New terms.'),
        updatedAt: LATER.toISOString(),
      },
      editCounter: 1,
      updatedAt: LATER.toISOString(),
    });
    // The policy whose words did not change keeps its date.
    expect(data.privacyPolicy.updatedAt).not.toBe(LATER.toISOString());
    expect(demo.as(null).get<SiteSettings>(ADDRESS).data).toEqual(data);
  });

  it('keeps the stored logo when its address is sent again, and removes it with null', () => {
    const demo = harness().as('morgan');
    demo.put(ADDRESS, bodyOf(demo, { logo: { dataUrl: CIRCLE } }));
    expect(
      demo.put<SiteSettings>(ADDRESS, bodyOf(demo)).data.logo?.dataUrl,
    ).toBe(CIRCLE);
    expect(
      demo.put<SiteSettings>(ADDRESS, bodyOf(demo, { logo: null })).data.logo,
    ).toBeNull();
  });

  it('survives a reload of the page, and a reset puts the seed back', () => {
    const demo = harness().as('morgan');
    demo.put(
      ADDRESS,
      bodyOf(demo, {
        companyName: 'Harbour and Finch',
        logo: { dataUrl: CIRCLE },
      }),
    );
    demo.backend.store.reload();
    expect(demo.get<SiteSettings>(ADDRESS).data).toMatchObject({
      companyName: 'Harbour and Finch',
      logo: { dataUrl: CIRCLE },
    });
    demo.post('/demo/reset');
    expect(demo.get<SiteSettings>(ADDRESS).data).toMatchObject({
      companyName: 'Larkfield Works',
      logo: null,
      editCounter: 0,
    });
  });

  it('refuses a change read from settings that have changed since', () => {
    const demo = harness().as('morgan');
    const stale = bodyOf(demo, { companyName: 'Second' });
    demo.put(ADDRESS, bodyOf(demo, { companyName: 'First' }));
    const answer = demo.put(ADDRESS, stale);
    expect(answer.status).toBe(409);
    expect(answer.error).toMatchObject({
      code: 'SITE_SETTINGS_STALE',
      details: { editCounter: 1 },
    });
    expect(demo.get<SiteSettings>(ADDRESS).data.companyName).toBe('First');
  });

  it('refuses an empty name, a line that is too long and a field it does not know, naming each', () => {
    const demo = harness().as('morgan');
    const answer = demo.put(
      ADDRESS,
      bodyOf(demo, {
        companyName: ' ',
        copyrightLine: 'a'.repeat(201),
        look: 'x',
      }),
    );
    expect(answer.status).toBe(400);
    expect(answer.error?.code).toBe('VALIDATION_FAILED');
    expect(
      (answer.error?.details as { fields: { path: string }[] }).fields.map(
        ({ path }) => path,
      ),
    ).toEqual(['look', 'companyName', 'copyrightLine']);
  });

  it.each([
    [
      'a script',
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    ],
    [
      'an event handler',
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
    ],
    [
      'a reference outside itself',
      '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://elsewhere.example/a.svg#x"/></svg>',
    ],
  ])('refuses a vector logo holding %s, and keeps nothing', (_, svg) => {
    const demo = harness().as('morgan');
    const answer = demo.put(
      ADDRESS,
      bodyOf(demo, {
        companyName: 'Changed',
        logo: { dataUrl: svgAddress(svg) },
      }),
    );
    expect(answer.status).toBe(422);
    expect(answer.error).toMatchObject({
      code: 'SITE_LOGO_NOT_ACCEPTED',
      details: { reason: 'UNSAFE' },
    });
    expect(demo.get<SiteSettings>(ADDRESS).data).toMatchObject({
      companyName: 'Larkfield Works',
      logo: null,
      editCounter: 0,
    });
  });

  it('refuses a logo of another kind and one that is too large', () => {
    const demo = harness().as('morgan');
    expect(
      demo.put(
        ADDRESS,
        bodyOf(demo, {
          logo: { dataUrl: `data:image/gif;base64,${btoa('GIF89a')}` },
        }),
      ).error,
    ).toMatchObject({
      code: 'SITE_LOGO_NOT_ACCEPTED',
      details: { reason: 'KIND' },
    });
    const large = `data:image/png;base64,${btoa('\u0089PNG\r\n\u001a\n' + 'a'.repeat(200 * 1024))}`;
    expect(
      demo.put(ADDRESS, bodyOf(demo, { logo: { dataUrl: large } })).error,
    ).toMatchObject({
      code: 'SITE_LOGO_NOT_ACCEPTED',
      details: { reason: 'TOO_LARGE' },
    });
  });

  it('refuses a policy with a javascript link, saying which policy and where', () => {
    const demo = harness().as('morgan');
    const answer = demo.put(
      ADDRESS,
      bodyOf(demo, {
        privacyPolicy: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: 'Read more',
                  marks: [
                    { type: 'link', attrs: { href: 'javascript:alert(1)' } },
                  ],
                },
              ],
            },
          ],
        },
      }),
    );
    expect(answer.status).toBe(422);
    expect(answer.error).toMatchObject({
      code: 'SITE_POLICY_NOT_ACCEPTED',
      details: {
        policy: 'privacyPolicy',
        reason: 'LINK',
        path: 'content.0.content.0.marks.0.attrs.href',
      },
    });
  });

  it('refuses a policy sent as markup', () => {
    const demo = harness().as('morgan');
    expect(
      demo.put(
        ADDRESS,
        bodyOf(demo, { termsOfUse: '<p onclick="x()">Hello</p>' }),
      ).error,
    ).toMatchObject({
      code: 'SITE_POLICY_NOT_ACCEPTED',
      details: { policy: 'termsOfUse', reason: 'SHAPE' },
    });
  });

  it('records a change in the audit trail by the names of what changed, never the words', () => {
    const demo = harness().as('morgan');
    demo.put(
      ADDRESS,
      bodyOf(demo, {
        companyName: 'Harbour and Finch',
        termsOfUse: words('Secret words.'),
      }),
    );
    const entry = demo.backend.store.read().auditEntries.at(-1);
    expect(entry).toMatchObject({
      action: 'SITE_SETTINGS_CHANGED',
      entityType: 'SITE_SETTINGS',
      entityLabel: 'Harbour and Finch',
      facts: { changed: 'companyName, termsOfUse' },
    });
    expect(JSON.stringify(entry)).not.toContain('Secret');
  });

  it('records nothing and moves no counter when nothing changed', () => {
    const demo = harness().as('morgan');
    const before = demo.backend.store.read().auditEntries.length;
    expect(demo.put<SiteSettings>(ADDRESS, bodyOf(demo)).data.editCounter).toBe(
      0,
    );
    expect(demo.backend.store.read().auditEntries).toHaveLength(before);
  });
});
