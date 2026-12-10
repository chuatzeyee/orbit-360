import {
  SITE_LOGO_MAX_BYTES,
  isSiteLogoMediaType,
  type SiteLogoRefusal,
} from '@orbit360/contract';

/** A chosen file as a logo to send, or why it cannot be one. */
export type ChosenLogo =
  | { readonly ok: true; readonly dataUrl: string }
  | { readonly ok: false; readonly reason: SiteLogoRefusal };

/**
 * Reads a chosen file as the `data:` address a logo is sent as. Only what
 * the browser can tell at once is judged here, its kind and its size; what
 * the picture holds is judged where it is saved.
 */
export function readLogoFile(file: File): Promise<ChosenLogo> {
  if (!isSiteLogoMediaType(file.type)) {
    return Promise.resolve({ ok: false, reason: 'KIND' });
  }
  if (file.size > SITE_LOGO_MAX_BYTES) {
    return Promise.resolve({ ok: false, reason: 'TOO_LARGE' });
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(
        typeof reader.result === 'string'
          ? // The browser may add parameters to the type; the address is rebuilt with the type alone.
            {
              ok: true,
              dataUrl: `data:${file.type};base64,${reader.result.slice(reader.result.indexOf(',') + 1)}`,
            }
          : { ok: false, reason: 'UNREADABLE' },
      );
    reader.onerror = () => resolve({ ok: false, reason: 'UNREADABLE' });
    reader.readAsDataURL(file);
  });
}
