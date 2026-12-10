import { VERIFIER_LENGTH, challengeOf, newVerifier } from './pkce';

describe('PKCE', () => {
  it('answers the example of RFC 7636, appendix B', async () => {
    expect(
      await challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    ).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('makes a secret of 64 unreserved characters, a new one each time', () => {
    const made = new Set(Array.from({ length: 50 }, () => newVerifier()));
    expect(made.size).toBe(50);
    for (const verifier of made) {
      expect(verifier).toHaveLength(VERIFIER_LENGTH);
      expect(verifier).toMatch(/^[A-Za-z0-9\-._~]+$/);
    }
  });
});
