import type { AccountSession, ApiResult } from '../backend/platform/platform-api';
import { callAccount } from './platform-session.store';
import { chooseWorkspace } from './workspace.choose';
import { chosenWorkspace } from './workspace.store';

/**
 * Enters the organisation an address names, before the platform answers
 * anything for the page: where the tab was not already in it, the account's
 * organisations are read and the one with that slug is noted as chosen. An
 * account that is not in it, or an organisation that is suspended or does
 * not exist, leaves nothing chosen: the page is then answered as for nobody,
 * and the sign-in page's guard says the one thing there is to say. A read
 * that fails changes nothing either.
 */
export async function enterTenant(
  slug: string,
  readSession: () => Promise<ApiResult<AccountSession>> = () =>
    callAccount((api) => api.session()),
): Promise<void> {
  if (chosenWorkspace()?.slug === slug) {
    return;
  }
  const read = await readSession().catch(() => null);
  if (!read?.ok) {
    return;
  }
  const found = read.data.memberships.find(
    (each) => each.slug === slug && !each.suspended,
  );
  if (found) {
    const { id, name, role } = found;
    chooseWorkspace({ id, name, role, slug });
  }
}
