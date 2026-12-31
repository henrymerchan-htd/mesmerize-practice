import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * PKCE (RFC 7636) helpers.
 * Step 2 of the launch: BFF makes a code_verifier (kept on the server) and sends only the code_challenge.
 * Step 4: BFF sends the code_verifier; the auth server hashes it and compares with the stored challenge.
 */

/** Random URL-safe string. 32 bytes -> 43 base64url chars (RFC 7636 allows 43-128). */
export function generateCodeVerifier(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

/** S256: BASE64URL(SHA256(ASCII(code_verifier))) */
export function codeChallengeS256(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

/** What the auth server does at the token endpoint. Constant-time compare. */
export function verifyPkce(codeVerifier: string, codeChallenge: string): boolean {
  const expected = Buffer.from(codeChallengeS256(codeVerifier));
  const given = Buffer.from(codeChallenge);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Random opaque value for `state` and `nonce`. */
export function randomToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

export function createPkcePair(): PkcePair {
  const codeVerifier = generateCodeVerifier();
  return { codeVerifier, codeChallenge: codeChallengeS256(codeVerifier), codeChallengeMethod: 'S256' };
}
