import { Inject, Injectable, Logger } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { sessionConfig, type SessionConfig } from '../../config/configuration.js';

/** What the BFF keeps per launch. The browser only ever sees the session id (cookie). */
export interface BffSession {
  id: string;
  iss: string; // FHIR base URL for this session
  patient: string; // from the token response, never from the browser
  encounter?: string;
  practice?: string;
  fhirUser?: string; // the clinician, from the id_token
  scopes: string[];
  csrfToken: string;
  expiresAt: number; // = access token expiry (no refresh token)
}

interface StoredSession extends BffSession {
  encryptedToken: string; // AES-256-GCM: iv.tag.ciphertext (base64url)
}

/**
 * Session store. Practice: in memory, token encrypted with a local key.
 * Real app: shared store, token encrypted with AWS KMS, keyed by the cookie value.
 */
@Injectable()
export class SessionStore {
  private readonly logger = new Logger(SessionStore.name);
  private readonly sessions = new Map<string, StoredSession>();
  private readonly key: Buffer;

  constructor(@Inject(sessionConfig.KEY) config: SessionConfig) {
    const fromEnv = config.encryptionKey ? Buffer.from(config.encryptionKey, 'base64') : undefined;
    if (fromEnv?.length === 32) {
      this.key = fromEnv;
    } else {
      this.logger.warn('SESSION_ENCRYPTION_KEY missing or not 32 bytes: using a random key (sessions end on restart).');
      this.key = randomBytes(32);
    }
  }

  create(data: Omit<BffSession, 'id' | 'csrfToken'>, accessToken: string): BffSession {
    this.sweep();
    const session: StoredSession = {
      ...data,
      id: randomBytes(32).toString('base64url'), // opaque, unguessable cookie value
      csrfToken: randomBytes(24).toString('base64url'),
      encryptedToken: this.encrypt(accessToken),
    };
    this.sessions.set(session.id, session);
    return this.publicView(session);
  }

  get(id: string | undefined): BffSession | undefined {
    if (!id) return undefined;
    const s = this.sessions.get(id);
    if (!s) return undefined;
    if (s.expiresAt <= Date.now()) {
      this.sessions.delete(id);
      return undefined;
    }
    return this.publicView(s);
  }

  /** Decrypts the token only when a FHIR call needs it. */
  accessToken(id: string): string | undefined {
    const s = this.sessions.get(id);
    return s && s.expiresAt > Date.now() ? this.decrypt(s.encryptedToken) : undefined;
  }

  destroy(id: string): void {
    this.sessions.delete(id);
  }

  /** For tests/inspection: what is actually stored (token encrypted). */
  rawForTest(id: string): StoredSession | undefined {
    return this.sessions.get(id);
  }

  private publicView({ encryptedToken: _omit, ...rest }: StoredSession): BffSession {
    return rest;
  }

  private encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
  }

  private decrypt(packed: string): string {
    const [iv, tag, data] = packed.split('.').map((p) => Buffer.from(p, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  }

  private sweep() {
    const now = Date.now();
    for (const [k, v] of this.sessions) if (v.expiresAt <= now) this.sessions.delete(k);
  }
}
