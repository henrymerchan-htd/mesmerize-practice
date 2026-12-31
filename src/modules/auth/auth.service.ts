import { BadGatewayException, BadRequestException, ForbiddenException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTPayload } from 'jose';
import { authConfig, type AuthConfig } from '../../config/configuration.js';
import { CLIENT_ASSERTION_TYPE, ClientAssertionService } from './client-assertion.service.js';
import { isAllowedIss } from './iss-allow-list.js';
import { codeChallengeS256, generateCodeVerifier, randomToken } from './pkce.util.js';
import { PreAuthStore } from './pre-auth.store.js';
import { missingScopes } from './scopes.util.js';
import { SessionStore, type BffSession } from './session.store.js';
import { SmartDiscoveryService } from './smart-discovery.service.js';

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number | string;
  scope?: string;
  id_token?: string;
  patient?: string;
  encounter?: string;
  ah_practice?: string;
  refresh_token?: string;
}

/**
 * The SMART EHR launch, end to end.
 *   startLaunch()      = /launch   : check iss, discover, make state/nonce/PKCE, save pre-auth, build /authorize URL
 *   completeCallback() = /callback : take pre-auth by state, swap code for token, check it, create the BFF session
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(authConfig.KEY) private readonly config: AuthConfig,
    private readonly discovery: SmartDiscoveryService,
    private readonly preAuth: PreAuthStore,
    private readonly sessions: SessionStore,
    private readonly assertions: ClientAssertionService,
  ) {}

  /** Returns the URL to redirect the browser to. */
  async startLaunch(iss: string | undefined, launch: string | undefined): Promise<string> {
    if (!iss || !launch) throw new BadRequestException('Missing iss or launch');
    if (!isAllowedIss(iss, this.config.allowedIss)) throw new BadRequestException('Unknown EHR (iss not allowed)');

    const smart = await this.discovery.discover(iss);

    const state = randomToken();
    const nonce = randomToken();
    const codeVerifier = generateCodeVerifier();

    this.preAuth.save(
      state,
      { iss, launch, codeVerifier, nonce, tokenEndpoint: smart.token_endpoint, jwksUri: smart.jwks_uri, createdAt: Date.now() },
      this.config.preAuthTtlMs,
    );

    const url = new URL(smart.authorization_endpoint);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      scope: this.config.scopes,
      launch,
      aud: iss, // must equal iss
      state,
      nonce,
      code_challenge: codeChallengeS256(codeVerifier),
      code_challenge_method: 'S256',
    }).toString();
    return url.toString();
  }

  /** Finishes the login. Returns the new session (its id goes in the cookie). */
  async completeCallback(query: { code?: string; state?: string; error?: string }): Promise<BffSession> {
    if (query.error) throw new UnauthorizedException(`EHR refused the login: ${query.error}`);
    if (!query.code || !query.state) throw new BadRequestException('Missing code or state');

    const pre = this.preAuth.take(query.state);
    if (!pre) throw new BadRequestException('Unknown or expired login (state). Please relaunch from the chart.');

    const token = await this.exchangeCode(pre.tokenEndpoint, query.code, pre.codeVerifier);

    if (!token.access_token || !/^bearer$/i.test(token.token_type ?? '')) throw new BadGatewayException('Unexpected token response');
    if (!token.patient) throw new ForbiddenException('No patient in launch context');

    const idClaims = token.id_token ? await this.checkIdToken(token.id_token, pre.nonce, pre.jwksUri) : undefined;

    const granted = (token.scope ?? '').split(' ').filter(Boolean);
    const missing = missingScopes(granted, this.config.requiredScopes);
    if (missing.length) throw new ForbiddenException(`Missing scopes: ${missing.join(' ')}`);

    const expiresIn = Number(token.expires_in); // Athena may send it as a string
    return this.sessions.create(
      {
        iss: pre.iss,
        patient: token.patient,
        encounter: token.encounter,
        practice: token.ah_practice,
        fhirUser: typeof idClaims?.fhirUser === 'string' ? idClaims.fhirUser : undefined,
        scopes: granted,
        expiresAt: Date.now() + (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600) * 1000,
      },
      token.access_token,
    );
    // refresh_token (if any) is ignored on purpose: no long-lived tokens in the BFF
  }

  /** Server to server: code + code_verifier (+ client_assertion) -> tokens. */
  private async exchangeCode(tokenEndpoint: string, code: string, codeVerifier: string): Promise<TokenResponse> {
    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.config.redirectUri,
      code_verifier: codeVerifier,
    });
    if (this.config.clientAuth === 'private_key_jwt') {
      form.set('client_assertion_type', CLIENT_ASSERTION_TYPE);
      form.set('client_assertion', await this.assertions.create(tokenEndpoint)); // aud = this token endpoint
    } else {
      form.set('client_id', this.config.clientId);
    }

    let res: globalThis.Response;
    try {
      res = await fetch(tokenEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: form,
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Token endpoint unreachable');
    }
    const body = (await res.json().catch(() => ({}))) as TokenResponse & { error?: string };
    if (!res.ok) {
      this.logger.warn(`Token exchange failed: ${res.status} ${body.error ?? ''}`); // never log the body: it can hold tokens
      throw new UnauthorizedException(`Token exchange failed (${body.error ?? res.status})`);
    }
    return body;
  }

  /** id_token: signature (if the EHR publishes jwks_uri), audience = our client_id, nonce must match. */
  private async checkIdToken(idToken: string, expectedNonce: string, jwksUri?: string): Promise<JWTPayload> {
    let claims: JWTPayload;
    if (jwksUri) {
      try {
        ({ payload: claims } = await jwtVerify(idToken, createRemoteJWKSet(new URL(jwksUri)), { audience: this.config.clientId }));
      } catch (err) {
        throw new UnauthorizedException(`Invalid id_token: ${(err as Error).message}`);
      }
    } else {
      this.logger.warn('EHR publishes no jwks_uri: id_token signature not checked (practice only; the real app requires it).');
      claims = decodeJwt(idToken);
    }
    if (claims.nonce !== undefined && claims.nonce !== expectedNonce) throw new UnauthorizedException('id_token nonce mismatch');
    if (claims.nonce === undefined) this.logger.warn('id_token has no nonce (sandbox). The real app requires it.');
    return claims;
  }
}
