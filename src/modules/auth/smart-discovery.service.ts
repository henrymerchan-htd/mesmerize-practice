import { BadGatewayException, Injectable, Logger } from '@nestjs/common';

/** The parts of .well-known/smart-configuration we use. */
export interface SmartConfiguration {
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri?: string;
  issuer?: string;
  code_challenge_methods_supported?: string[];
  token_endpoint_auth_signing_alg_values_supported?: string[];
}

/**
 * Discovery: {iss}/.well-known/smart-configuration tells us where /authorize and /token are.
 * Cached per iss for an hour (it rarely changes).
 */
@Injectable()
export class SmartDiscoveryService {
  private readonly logger = new Logger(SmartDiscoveryService.name);
  private readonly cache = new Map<string, { value: SmartConfiguration; expiresAt: number }>();
  private readonly ttlMs = 60 * 60 * 1000;

  async discover(iss: string): Promise<SmartConfiguration> {
    const key = iss.replace(/\/$/, '');
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.value;

    let body: Partial<SmartConfiguration>;
    try {
      const res = await fetch(`${key}/.well-known/smart-configuration`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      body = (await res.json()) as Partial<SmartConfiguration>;
    } catch (err) {
      this.logger.warn(`SMART discovery failed: ${(err as Error).message}`);
      throw new BadGatewayException('Could not read the EHR SMART configuration');
    }

    if (!body.authorization_endpoint || !body.token_endpoint) {
      throw new BadGatewayException('EHR SMART configuration is missing endpoints');
    }
    if (body.code_challenge_methods_supported && !body.code_challenge_methods_supported.includes('S256')) {
      throw new BadGatewayException('EHR does not support PKCE S256');
    }
    const value = body as SmartConfiguration;
    this.cache.set(key, { value, expiresAt: Date.now() + this.ttlMs });
    return value;
  }
}
