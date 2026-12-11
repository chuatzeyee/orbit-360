import { isSlug } from '@orbit360/contract';

/**
 * How an organisation's address is written. One build has one form, chosen
 * by its configuration:
 *
 * - `path`: `<site>/o/<slug>/`. It needs nothing but a static host, and is
 *   the form a site under a folder of a shared host can have.
 * - `subdomain`: `https://<slug>.<base domain>/`. It needs a domain and a
 *   host that answers every subdomain of it.
 */
export type TenantForm =
  | { readonly kind: 'path' }
  | { readonly kind: 'subdomain'; readonly baseDomain: string };

/** Where a page is: in an organisation's place, or in the root place, which is nobody's. */
export interface Place {
  /** The organisation's slug, or null in the root place. */
  readonly slug: string | null;
  /** What the router reads addresses under: the document's base, with `o/<slug>/` in the path form. */
  readonly routerBase: string;
}

/** The part of a path-form address that says "an organisation follows". */
export const TENANT_SEGMENT = 'o';

const PATH_FORM: TenantForm = { kind: 'path' };

/** A host name as a base domain may be written: labels of letters, digits and hyphens, at least two. */
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * The form this build was finished for, read from the root element, where the
 * build's finishing step writes it (`data-tenant`, `data-base-domain`).
 * Anything else, a served development build among it, is the path form.
 */
export function tenantFormOf(root: {
  getAttribute(name: string): string | null;
} | null): TenantForm {
  const baseDomain = root?.getAttribute('data-base-domain')?.toLowerCase() ?? '';
  return root?.getAttribute('data-tenant') === 'subdomain' &&
    HOST.test(baseDomain)
    ? { kind: 'subdomain', baseDomain }
    : PATH_FORM;
}

/** The folder a document's base address names, always ending in a slash. */
function folderOf(documentBase: string): string {
  let path: string;
  try {
    path = new URL(documentBase, 'http://orbit.invalid').pathname;
  } catch {
    path = '/';
  }
  return path.endsWith('/') ? path : path.slice(0, path.lastIndexOf('/') + 1);
}

/**
 * The place an address is in. A slug is taken from an address only where it
 * has the shape of one, exactly as written: anything else is the root place,
 * whose router then finds no such page.
 */
export function placeOf(
  location: { readonly hostname: string; readonly pathname: string },
  documentBase: string,
  form: TenantForm,
): Place {
  const folder = folderOf(documentBase);
  if (form.kind === 'subdomain') {
    const host = location.hostname.toLowerCase();
    const suffix = `.${form.baseDomain}`;
    const label = host.endsWith(suffix) ? host.slice(0, -suffix.length) : '';
    // One label only: the certificate covers no deeper name, and `www` is the root's own.
    return {
      slug: label !== 'www' && isSlug(label) ? label : null,
      routerBase: folder,
    };
  }
  const prefix = `${folder}${TENANT_SEGMENT}/`;
  if (location.pathname.startsWith(prefix)) {
    const rest = location.pathname.slice(prefix.length);
    const slug = rest.split('/')[0];
    if (isSlug(slug)) {
      return { slug, routerBase: `${prefix}${slug}/` };
    }
  }
  return { slug: null, routerBase: folder };
}

/** A path inside the application: from its root, with nothing a browser could read as another site. */
function insidePath(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    return '';
  }
  try {
    const url = new URL(path, 'http://orbit.invalid');
    return url.origin === 'http://orbit.invalid' && !url.pathname.startsWith('//')
      ? (url.pathname + url.search + url.hash).slice(1)
      : '';
  } catch {
    return '';
  }
}

/**
 * The whole address of a path in an organisation's place, or in the root
 * place where the slug is null. This is the only code that writes such an
 * address: a slug that has not the shape of one is the root place, and a
 * path that would leave the application is its first page, so nothing typed
 * by anyone reaches the browser's address bar unread.
 */
export function addressOf(
  slug: string | null,
  path: string,
  here: Pick<URL, 'protocol' | 'host' | 'hostname' | 'port'>,
  documentBase: string,
  form: TenantForm,
): string {
  const folder = folderOf(documentBase);
  const inside = insidePath(path);
  const into = slug !== null && isSlug(slug) ? slug : null;
  if (form.kind === 'subdomain') {
    // Off the base domain (a preview host, a local server) there are no subdomains to go to.
    const hostname = here.hostname.toLowerCase();
    const onBase =
      hostname === form.baseDomain ||
      hostname.endsWith(`.${form.baseDomain}`);
    if (onBase) {
      const port = here.port ? `:${here.port}` : '';
      const host = `${into ? `${into}.` : ''}${form.baseDomain}${port}`;
      return `${here.protocol}//${host}${folder}${inside}`;
    }
  }
  const place = into ? `${TENANT_SEGMENT}/${into}/` : '';
  return `${here.protocol}//${here.host}${folder}${place}${inside}`;
}

/**
 * An organisation's address as a person reads it before it exists: the same
 * text `addressOf` would write, with whatever has been typed so far in the
 * slug's place.
 */
export function addressPreview(
  typed: string,
  here: Pick<URL, 'protocol' | 'host' | 'hostname' | 'port'>,
  documentBase: string,
  form: TenantForm,
): { readonly before: string; readonly slug: string; readonly after: string } {
  const marker = 'zz-slug-zz';
  const [before, after] = addressOf(marker, '/', here, documentBase, form).split(
    marker,
  );
  return { before, slug: typed, after: after ?? '' };
}
