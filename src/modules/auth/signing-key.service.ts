import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { calculateJwkThumbprint, exportJWK, importPKCS8, importSPKI, type JWK, type CryptoKey } from 'jose';
import { authConfig, type AuthConfig } from '../../config/configuration.js';

/**
 * Holds our signing key pair.
 * Practice: loads keys/private.pem + keys/public.pem (npm run keys:generate), or makes a temporary in-memory pair.
 * Real platform: the private key is an asymmetric AWS KMS key; we call KMS Sign and never see the key itself.
 */
@Injectable()
export class SigningKeyService implements OnModuleInit {
  private readonly logger = new Logger(SigningKeyService.name);
  private privateKey!: CryptoKey;
  private publicJwk!: JWK;
  private keyId!: string;

  constructor(@Inject(authConfig.KEY) private readonly config: AuthConfig) {}

  async onModuleInit() {
    const { privatePem, publicPem } = this.loadOrCreatePems();
    const alg = this.config.signingAlg;
    this.privateKey = await importPKCS8(privatePem, alg);
    const publicKey = await importSPKI(publicPem, alg, { extractable: true });
    const jwk = await exportJWK(publicKey);
    // kid = RFC 7638 thumbprint: stable for the same key, changes when the key rotates
    this.keyId = await calculateJwkThumbprint(jwk);
    this.publicJwk = { ...jwk, kid: this.keyId, alg, use: 'sig' };
  }

  get alg(): string {
    return this.config.signingAlg;
  }

  get kid(): string {
    return this.keyId;
  }

  get signingKey(): CryptoKey {
    return this.privateKey;
  }

  /** Public part only, for the JWKS endpoint. Never includes private fields (d, p, q...). */
  get jwk(): JWK {
    return this.publicJwk;
  }

  private loadOrCreatePems(): { privatePem: string; publicPem: string } {
    const privPath = join(this.config.keyDir, 'private.pem');
    const pubPath = join(this.config.keyDir, 'public.pem');
    if (existsSync(privPath) && existsSync(pubPath)) {
      return { privatePem: readFileSync(privPath, 'utf8'), publicPem: readFileSync(pubPath, 'utf8') };
    }
    this.logger.warn('No key files found: using a temporary key. Run `npm run keys:generate` to keep one.');
    const pair = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    return { privatePem: pair.privateKey, publicPem: pair.publicKey };
  }
}
