import {
  NO_STRUCTURE,
  type IsoDateTime,
  type SiteLogo,
  type SiteSettings,
} from '@orbit360/contract';
import { Refusal } from '../../answers';
import { fieldsOf, type Asked, type Built } from '../context';
import {
  forgetLogo,
  keepLogo,
  keptLogo,
  logoOf,
  smallLogo,
} from '../logo';

/** The settings as the database answers them: no logo, only the number of its version (0 for none). */
interface WireSettings extends Omit<SiteSettings, 'logo'> {
  readonly logoVersion: number;
}

const EMPTY_DOCUMENT = { type: 'doc', content: [] } as const;

/**
 * What is shown where no workspace is chosen: the product's own name, no
 * logo and no copyright line. The platform's own privacy and terms pages are
 * pages of the application, not settings of a workspace.
 */
function settingsOfNoWorkspace(now: Date): SiteSettings {
  return {
    companyName: 'Orbit',
    logo: null,
    copyrightLine: '',
    privacyPolicy: { content: EMPTY_DOCUMENT, updatedAt: null },
    termsOfUse: { content: EMPTY_DOCUMENT, updatedAt: null },
    structure: NO_STRUCTURE,
    editCounter: 0,
    updatedAt: now.toISOString() as IsoDateTime,
  } as unknown as SiteSettings;
}

/**
 * The logo of the version the settings name: the one kept for the tab, or
 * fetched once and kept. A fetch that is refused (the hour's allowance is
 * small) leaves the settings without a logo and is not a failure of the page.
 */
async function logoFor(
  asked: Asked,
  version: number,
): Promise<SiteLogo | null> {
  if (version === 0) {
    return null;
  }
  const workspace = asked.workspace();
  const held = keptLogo(asked.kept, workspace, version);
  if (held !== null) {
    return held;
  }
  try {
    const fetched = await asked.call<{
      readonly base64: string;
      readonly version: number;
    }>('workspace_logo', { version });
    keepLogo(asked.kept, workspace, fetched.version, fetched.base64);
    return logoOf(fetched.base64);
  } catch (thrown) {
    if (thrown instanceof Refusal) {
      return null;
    }
    throw thrown;
  }
}

async function withLogo(
  asked: Asked,
  wire: WireSettings,
): Promise<SiteSettings> {
  return { ...wire, logo: await logoFor(asked, wire.logoVersion) };
}

export const siteSettings: Built = async (asked): Promise<SiteSettings> => {
  if (asked.auth.workspaceId() === null) {
    return settingsOfNoWorkspace(asked.now);
  }
  return withLogo(asked, await asked.call<WireSettings>('site_settings'));
};

/**
 * Saves the settings, then the logo if it changed. They are two calls: the
 * words first, so that a stale copy is refused before a picture is stored.
 * If the logo is then refused, the answer is that refusal and the page reads
 * the settings again, which hold the words just saved.
 */
export const saveSiteSettings: Built = async (
  asked,
): Promise<SiteSettings> => {
  {
    const { editCounter, logo, ...words } = fieldsOf(asked.body);
    const workspace = asked.workspace();
    const before = await asked.call<WireSettings>('site_settings');
    const shown = await logoFor(asked, before.logoVersion);
    const saved = await asked.call<WireSettings>('save_site_settings', {
      body: JSON.stringify({ ...words, logo: null }),
      edit_counter: editCounter,
    });
    const wanted =
      typeof logo === 'object' && logo !== null
        ? (logo as { readonly dataUrl?: unknown }).dataUrl
        : null;
    if (wanted === null || wanted === undefined) {
      if (before.logoVersion !== 0) {
        await asked.call('remove_workspace_logo');
        forgetLogo(asked.kept, workspace);
      }
      return { ...saved, logo: null };
    }
    if (typeof wanted !== 'string') {
      throw new Refusal(
        'SITE_LOGO_NOT_ACCEPTED',
        'The logo cannot be used. Choose another picture.',
        { reason: 'NOT_AN_IMAGE' },
      );
    }
    // The picture the page was given back unchanged: nothing to store.
    if (shown !== null && shown.dataUrl === wanted) {
      return { ...saved, logo: shown };
    }
    const base64 = await smallLogo(wanted, asked.drawLogo);
    const stored = await asked.call<{ readonly logoVersion: number }>(
      'save_workspace_logo',
      { png_base64: base64 },
    );
    keepLogo(asked.kept, workspace, stored.logoVersion, base64);
    return {
      ...saved,
      logoVersion: stored.logoVersion,
      logo: logoOf(base64),
    } as SiteSettings;
  }
};
