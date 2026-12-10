/**
 * Where the platform is: read once from a file served beside the application,
 * so that one build can be pointed at another project without a rebuild.
 * Both values are public by design: the key opens nothing that a signed-out
 * visitor may not call.
 */
export interface PlatformConfig {
  /** The project's address, with no path. */
  readonly supabaseUrl: string;
  /** Only where sign-in is answered at another address than the Data API: the local test harness. */
  readonly authUrl?: string;
  readonly publishableKey: string;
  /** False until the Google client exists: nobody is then offered a sign-in that cannot work. */
  readonly googleEnabled: boolean;
}

export const PLATFORM_CONFIG_FILE = 'platform.config.json';

const withoutSlash = (address: string): string => address.replace(/\/+$/, '');

function isAddress(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  try {
    return /^https?:$/.test(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** The configuration, if the document read is one; otherwise `null`. */
export function platformConfigFrom(read: unknown): PlatformConfig | null {
  if (typeof read !== 'object' || read === null) {
    return null;
  }
  const { supabaseUrl, authUrl, publishableKey, googleEnabled } = read as Record<
    string,
    unknown
  >;
  if (
    !isAddress(supabaseUrl) ||
    (authUrl !== undefined && !isAddress(authUrl)) ||
    typeof publishableKey !== 'string' ||
    publishableKey === '' ||
    typeof googleEnabled !== 'boolean'
  ) {
    return null;
  }
  return {
    supabaseUrl: withoutSlash(supabaseUrl),
    ...(authUrl === undefined ? {} : { authUrl: withoutSlash(authUrl) }),
    publishableKey,
    googleEnabled,
  };
}

/**
 * Where a function of the Data API is called. The hosted gateway serves it
 * under `/rest/v1`; the local harness is the Data API itself, with no prefix,
 * and is told apart by having its own address for sign-in.
 */
export function rpcAddress(config: PlatformConfig, name: string): string {
  const prefix = config.authUrl === undefined ? '/rest/v1' : '';
  return `${config.supabaseUrl}${prefix}/rpc/${name}`;
}

/** Where a call of the Auth server goes: `authAddress(config, 'token')`. */
export function authAddress(config: PlatformConfig, path: string): string {
  return `${config.authUrl ?? config.supabaseUrl}/auth/v1/${path}`;
}

let loaded: Promise<PlatformConfig | null> | undefined;

/**
 * The configuration of this build, fetched once. `null` where the file is
 * missing or is not a configuration: the platform is then not offered.
 */
export function loadPlatformConfig(
  fetcher: typeof fetch = globalThis.fetch.bind(globalThis),
  base: string = globalThis.document?.baseURI ?? 'http://localhost/',
): Promise<PlatformConfig | null> {
  loaded ??= fetcher(new URL(PLATFORM_CONFIG_FILE, base).toString(), {
    cache: 'no-cache',
  })
    .then((answer) => (answer.ok ? answer.json() : null))
    .then(platformConfigFrom)
    .catch(() => null);
  return loaded;
}

/** For tests: read the file again at the next call. */
export function forgetPlatformConfig(): void {
  loaded = undefined;
}
