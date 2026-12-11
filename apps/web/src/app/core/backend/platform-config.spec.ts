import {
  authAddress,
  forgetPlatformConfig,
  loadPlatformConfig,
  platformConfigFrom,
  rpcAddress,
} from './platform-config';

const HOSTED = {
  supabaseUrl: 'https://project.example.test/',
  publishableKey: 'key',
  googleEnabled: false,
};

const serving = (body: unknown, ok = true) =>
  (() =>
    Promise.resolve({
      ok,
      json: () => Promise.resolve(body),
    })) as unknown as typeof fetch;

describe('the platform configuration', () => {
  beforeEach(() => forgetPlatformConfig());

  it('reads a whole configuration and drops a trailing slash', () => {
    expect(platformConfigFrom(HOSTED)).toEqual({
      ...HOSTED,
      supabaseUrl: 'https://project.example.test',
    });
  });

  it.each([
    null,
    'text',
    { ...HOSTED, supabaseUrl: 'javascript:alert(1)' },
    { ...HOSTED, supabaseUrl: 'not an address' },
    { ...HOSTED, publishableKey: '' },
    { ...HOSTED, googleEnabled: 'yes' },
    { ...HOSTED, authUrl: 'ftp://elsewhere.example.test' },
  ])('takes nothing that is not one: %j', (read) => {
    expect(platformConfigFrom(read)).toBeNull();
  });

  it('reads the operator’s contact where the build names one, whole or not at all', () => {
    const base = {
      supabaseUrl: 'https://project.example',
      publishableKey: 'key',
      googleEnabled: true,
    };
    expect(
      platformConfigFrom({
        ...base,
        operatorContact: { name: ' The operator ', email: 'operator@orbit.example' },
      })?.operatorContact,
    ).toEqual({ name: 'The operator', email: 'operator@orbit.example' });
    for (const wrong of [
      { name: 'The operator' },
      { name: '', email: 'operator@orbit.example' },
      { name: 'The operator', email: 'not an address' },
      'operator@orbit.example',
      null,
    ]) {
      const read = platformConfigFrom({ ...base, operatorContact: wrong });
      expect(read).not.toBeNull();
      expect(read?.operatorContact).toBeUndefined();
    }
  });

  it('calls a function under /rest/v1 on the hosted gateway, and sign-in at the same host', () => {
    const config = platformConfigFrom(HOSTED);
    if (!config) throw new Error('not read');
    expect(rpcAddress(config, 'me')).toBe(
      'https://project.example.test/rest/v1/rpc/me',
    );
    expect(authAddress(config, 'token')).toBe(
      'https://project.example.test/auth/v1/token',
    );
  });

  it('calls the local harness with no prefix, and sign-in at its own address', () => {
    const config = platformConfigFrom({
      ...HOSTED,
      supabaseUrl: 'http://127.0.0.1:3311',
      authUrl: 'http://127.0.0.1:3312/',
    });
    if (!config) throw new Error('not read');
    expect(rpcAddress(config, 'me')).toBe('http://127.0.0.1:3311/rpc/me');
    expect(authAddress(config, 'logout')).toBe(
      'http://127.0.0.1:3312/auth/v1/logout',
    );
  });

  it('is fetched once from beside the application', async () => {
    const asked: string[] = [];
    const fetcher = ((address: string) => {
      asked.push(address);
      return serving(HOSTED)(address);
    }) as unknown as typeof fetch;
    const first = await loadPlatformConfig(fetcher, 'https://site.example.test/orbit-360/');
    const second = await loadPlatformConfig(fetcher, 'https://site.example.test/orbit-360/');
    expect(first?.googleEnabled).toBe(false);
    expect(second).toBe(first);
    expect(asked).toEqual([
      'https://site.example.test/orbit-360/platform.config.json',
    ]);
  });

  it('is null where the file is missing, is not a configuration, or cannot be fetched', async () => {
    expect(await loadPlatformConfig(serving(null, false), 'http://localhost/')).toBeNull();
    forgetPlatformConfig();
    expect(await loadPlatformConfig(serving({ nothing: true }), 'http://localhost/')).toBeNull();
    forgetPlatformConfig();
    const failing = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
    expect(await loadPlatformConfig(failing, 'http://localhost/')).toBeNull();
  });
});
