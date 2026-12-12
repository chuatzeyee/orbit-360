// Which pages may call the coach from a browser. The origin is echoed only
// when it is one of ours; any other page gets no header and the browser
// refuses the answer.

export const PUBLIC_ORIGINS = ['https://chuatzeyee.github.io'] as const;

const LOCAL_ORIGIN = /^http:\/\/((?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export function originAllowed(origin: string | null, local: boolean): boolean {
  if (!origin) {
    return false;
  }
  if ((PUBLIC_ORIGINS as readonly string[]).includes(origin)) {
    return true;
  }
  return local && LOCAL_ORIGIN.test(origin);
}

/** The headers every answer carries, refusals included. */
export function corsHeaders(origin: string | null, local: boolean): Record<string, string> {
  const headers: Record<string, string> = { vary: 'Origin' };
  if (originAllowed(origin, local)) {
    headers['access-control-allow-origin'] = origin as string;
    headers['access-control-allow-headers'] = 'authorization, apikey, content-type, x-client-info';
    headers['access-control-allow-methods'] = 'POST, OPTIONS';
    headers['access-control-max-age'] = '600';
  }
  return headers;
}
