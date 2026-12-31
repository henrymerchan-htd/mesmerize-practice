import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { authConfig, type AuthConfig } from '../../config/configuration.js';
import { SigningKeyService } from './signing-key.service.js';

export const CLIENT_ASSERTION_TYPE = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer';

/**
 * Builds the `client_assertion` for private_key_jwt (SMART "asymmetric" client auth).
 * Sent to the token endpoint in launch step 4 (provider app) and in the service app's client_credentials call.
 *
 * Header:  { alg, kid, typ: "JWT" }
 * Claims:  iss = sub = client_id, aud = token URL, iat, exp (short), jti (unique, single use)
 */
@Injectable()
export class ClientAssertionService {
  constructor(
    @Inject(authConfig.KEY) private readonly config: AuthConfig,
    private readonly keys: SigningKeyService,
  ) {}

  async create(audience: string = this.config.tokenUrl): Promise<string> {
    return new SignJWT({})
      .setProtectedHeader({ alg: this.keys.alg, kid: this.keys.kid, typ: 'JWT' })
      .setIssuer(this.config.clientId)
      .setSubject(this.config.clientId)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(this.config.assertionTtl)
      .setJti(randomUUID())
      .sign(this.keys.signingKey);
  }

  /** The form fields that go next to grant_type / code / code_verifier in the token request. */
  async tokenRequestFields(): Promise<Record<string, string>> {
    return {
      client_assertion_type: CLIENT_ASSERTION_TYPE,
      client_assertion: await this.create(),
    };
  }
}
