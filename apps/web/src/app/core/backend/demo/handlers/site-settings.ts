import type { IsoDateTime, SiteSettings } from '@orbit360/contract';
import { siteSettingsChange } from '@orbit360/engine';
import { refuse, validationFailed } from '../../answers';
import { read, write } from '../context';
import type { ModuleRoutes } from '../registry';
import { seedSiteSettings } from '../seed/site-settings';
import type { ReadState } from '../state';

/**
 * Organisation settings: the company's name and logo, the copyright line and the two
 * policies. Anyone reads them; a super administrator replaces them whole.
 * Every rule of a change is the engine's.
 */

/** The settings as they stand. A snapshot from before they existed holds none, and reads the seed's. */
export function siteSettingsOf(state: ReadState, now: Date): SiteSettings {
  return {
    ...(state.settings.site ?? seedSiteSettings(now)),
    structure: state.structure,
  };
}

export const siteSettingsRoutes: ModuleRoutes = {
  'GET /site-settings': read(
    'PUBLIC',
    ({ state, now }): SiteSettings => siteSettingsOf(state, now),
  ),

  'PUT /site-settings': write('SUPER_ADMIN', (context): SiteSettings => {
    const stored = siteSettingsOf(context.state, context.now);
    const checked = siteSettingsChange.checkSiteSettingsUpdate(context.body);
    switch (checked.kind) {
      case 'INVALID':
        throw validationFailed(checked.fields);
      case 'LOGO':
        throw refuse(
          'SITE_LOGO_NOT_ACCEPTED',
          'The logo cannot be used. Choose a PNG, JPEG, WebP or SVG picture of 200 kB or less; an SVG may hold no script and refer to nothing outside itself.',
          { reason: checked.reason },
        );
      case 'POLICY':
        throw refuse(
          'SITE_POLICY_NOT_ACCEPTED',
          'A policy holds formatting or a link that is not allowed, or is too long.',
          {
            policy: checked.policy,
            reason: checked.reason,
            path: checked.path,
          },
        );
    }
    const { change } = checked;
    if (!siteSettingsChange.isCurrent(stored, change)) {
      throw refuse(
        'SITE_SETTINGS_STALE',
        'The site settings were changed since you opened them.',
        { editCounter: stored.editCounter },
      );
    }
    const changed = siteSettingsChange.changedFields(stored, change);
    if (changed.length === 0) {
      return stored;
    }
    const site = siteSettingsChange.applySiteSettingsChange(
      stored,
      change,
      context.now.toISOString() as IsoDateTime,
    );
    context.state.settings = { ...context.state.settings, site };
    context.audit({
      action: 'SITE_SETTINGS_CHANGED',
      entityType: 'SITE_SETTINGS',
      entityLabel: site.companyName,
      facts: { changed: changed.join(', ') },
    });
    return site;
  }),
};
