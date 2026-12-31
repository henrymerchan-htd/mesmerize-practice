import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { generateKeyPair, SignJWT } from 'jose';
import { AuthService } from './auth.service.js';
import type { ClientAssertionService } from './client-assertion.service.js';
import { codeChallengeS256 } from './pkce.util.js';
import { PreAuthStore } from './pre-auth.store.js';
import { SessionStore } from './session.store.js';
import type { SmartDiscoveryService } from './smart-discovery.service.js';

const ISS = 'https://launch.smarthealthit.org/v/r4/sim/abc/fhir';
const config = {
  clientId: 'mz-client',
  tokenUrl: 'unused',
  signingAlg: 'RS384',
  keyDir: 'keys',
  assertionTtl: '5m',
  allowedIss: ['https://launch.smarthealthit.org/v/r4/*'],
  redirectUri: 'http://localhost:3000/callback',
  scopes: 'launch openid fhirUser patient/Condition.rs',
  requiredScopes: ['launch', 'patient/Condition.rs'],
  clientAuth: 'private_key_jwt' as const,
  preAuthTtlMs: 300_000,
  afterLoginPath: '/app',
};

describe('AuthService (SMART launch)', () => {
  const discovery = {
    discover: vi.fn().mockResolvedValue({
      authorization_endpoint: 'https://ehr.test/authorize',
      token_endpoint: 'https://ehr.test/token',
    }),
  } as unknown as SmartDiscoveryService;
  const assertions = { create: vi.fn().mockResolvedValue('signed.jwt.here') } as unknown as ClientAssertionService;

  let preAuth: PreAuthStore;
  let sessions: SessionStore;
  let service: AuthService;

  beforeEach(() => {
    preAuth = new PreAuthStore();
    sessions = new SessionStore({ cookieName: 'mz_session', cookieSecure: true, encryptionKey: Buffer.alloc(32, 1).toString('base64') });
    service = new AuthService(config, discovery, preAuth, sessions, assertions);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('/launch: builds the authorize URL with state, nonce, PKCE challenge, aud = iss', async () => {
    const url = new URL(await service.startLaunch(ISS, 'LAUNCH-123'));
    const p = url.searchParams;
    expect(url.origin + url.pathname).toBe('https://ehr.test/authorize');
    expect(p.get('response_type')).toBe('code');
    expect(p.get('client_id')).toBe('mz-client');
    expect(p.get('launch')).toBe('LAUNCH-123');
    expect(p.get('aud')).toBe(ISS);
    expect(p.get('code_challenge_method')).toBe('S256');
    expect(p.get('state')).toBeTruthy();
    expect(p.get('nonce')).toBeTruthy();
    expect(p.get('code_verifier')).toBeNull(); // the secret never goes in the URL

    const saved = preAuth.take(p.get('state')!)!;
    expect(codeChallengeS256(saved.codeVerifier)).toBe(p.get('code_challenge'));
  });

  it('/launch: rejects an iss that is not allowed', async () => {
    await expect(service.startLaunch('https://evil.test/fhir', 'x')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('/callback: rejects an unknown state', async () => {
    await expect(service.completeCallback({ code: 'c', state: 'never-issued' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('/callback: swaps the code, checks nonce + scopes, and creates a session', async () => {
    const url = new URL(await service.startLaunch(ISS, 'LAUNCH-123'));
    const state = url.searchParams.get('state')!;
    const nonce = url.searchParams.get('nonce')!;

    const { privateKey } = await generateKeyPair('RS256');
    const idToken = await new SignJWT({ nonce, fhirUser: 'Practitioner/1042' })
      .setProtectedHeader({ alg: 'RS256' }).setAudience('mz-client').setIssuedAt().setExpirationTime('5m').sign(privateKey);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        access_token: 'ACCESS-TOKEN', token_type: 'Bearer', expires_in: '3600',
        scope: 'launch openid fhirUser patient/Condition.read', id_token: idToken,
        patient: 'p-123', encounter: 'e-77120',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const session = await service.completeCallback({ code: 'CODE', state });

    // token request: code + verifier + client assertion, sent server to server
    const [tokenUrl, init] = fetchMock.mock.calls[0];
    const form = new URLSearchParams(init.body as URLSearchParams);
    expect(tokenUrl).toBe('https://ehr.test/token');
    expect(form.get('grant_type')).toBe('authorization_code');
    expect(form.get('code')).toBe('CODE');
    expect(form.get('code_verifier')).toHaveLength(43);
    expect(form.get('client_assertion')).toBe('signed.jwt.here');

    // session: patient from the token response, token encrypted at rest
    expect(session.patient).toBe('p-123');
    expect(session.encounter).toBe('e-77120');
    expect(session.fhirUser).toBe('Practitioner/1042');
    expect(sessions.accessToken(session.id)).toBe('ACCESS-TOKEN');
    expect(session.expiresAt - Date.now()).toBeGreaterThan(3_590_000);

    // state is single use
    await expect(service.completeCallback({ code: 'CODE', state })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('/callback: rejects a wrong nonce', async () => {
    const state = new URL(await service.startLaunch(ISS, 'L')).searchParams.get('state')!;
    const { privateKey } = await generateKeyPair('RS256');
    const idToken = await new SignJWT({ nonce: 'someone-elses' }).setProtectedHeader({ alg: 'RS256' }).sign(privateKey);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: 'T', token_type: 'bearer', expires_in: 3600, scope: 'launch patient/Condition.rs', id_token: idToken, patient: 'p',
    }), { status: 200 })));
    await expect(service.completeCallback({ code: 'C', state })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('/callback: rejects when a required scope was not granted', async () => {
    const state = new URL(await service.startLaunch(ISS, 'L')).searchParams.get('state')!;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: 'T', token_type: 'Bearer', expires_in: 3600, scope: 'launch', patient: 'p',
    }), { status: 200 })));
    await expect(service.completeCallback({ code: 'C', state })).rejects.toBeInstanceOf(ForbiddenException);
  });
});
