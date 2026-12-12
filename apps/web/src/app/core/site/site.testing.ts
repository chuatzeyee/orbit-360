import type { Provider } from '@angular/core';
import {
  NO_STRUCTURE,
  type IsoDateTime,
  type OrgStructure,
  type RichTextDocument,
  type SiteSettings,
} from '@orbit360/contract';
import { SiteSettingsStore } from './site-settings.store';

// What the specs of the site settings share. Test sources only.

export const words = (text: string): RichTextDocument => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

export const NO_WORDS: RichTextDocument = { type: 'doc', content: [] };

/** A vector picture as a logo is kept. */
export const A_LOGO = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>')}`;

export function someSettings(over: Partial<SiteSettings> = {}): SiteSettings {
  return {
    companyName: 'Larkfield Works',
    logo: null,
    copyrightLine: 'Copyright 2026 Larkfield Works, an invented company',
    privacyPolicy: {
      content: words('An example privacy policy.'),
      updatedAt: '2026-09-11T02:00:00.000Z' as IsoDateTime,
    },
    termsOfUse: { content: NO_WORDS, updatedAt: null },
    structure: NO_STRUCTURE,
    editCounter: 3,
    updatedAt: '2026-09-11T02:00:00.000Z' as IsoDateTime,
    ...over,
  };
}

export const withLogo = (): SiteSettings =>
  someSettings({
    logo: { mediaType: 'image/svg+xml', dataUrl: A_LOGO, byteSize: 60 },
  });

/** The site settings already read, holding the structure given: for a page that names the organisation's levels. */
export function withStructure(structure: OrgStructure): Provider {
  return {
    provide: SiteSettingsStore,
    useFactory: () => {
      const store = new SiteSettingsStore();
      store.set(someSettings({ structure }));
      return store;
    },
  };
}
