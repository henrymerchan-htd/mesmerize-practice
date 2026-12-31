import { codeChallengeS256, createPkcePair, generateCodeVerifier, randomToken, verifyPkce } from './pkce.util.js';

describe('PKCE', () => {
  it('matches the RFC 7636 Appendix B test vector', () => {
    expect(codeChallengeS256('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('generates a verifier of 43 URL-safe characters', () => {
    const v = generateCodeVerifier();
    expect(v).toHaveLength(43);
    expect(v).toMatch(/^[A-Za-z0-9\-_]+$/);
  });

  it('generates a different verifier every time', () => {
    expect(generateCodeVerifier()).not.toBe(generateCodeVerifier());
  });

  it('verifies a matching pair and rejects a wrong verifier', () => {
    const { codeVerifier, codeChallenge } = createPkcePair();
    expect(verifyPkce(codeVerifier, codeChallenge)).toBe(true);
    expect(verifyPkce(generateCodeVerifier(), codeChallenge)).toBe(false); // a thief without the verifier
  });

  it('random tokens for state / nonce are long and unique', () => {
    const a = randomToken();
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(a).not.toBe(randomToken());
  });
});
