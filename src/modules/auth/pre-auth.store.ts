import { Injectable } from '@nestjs/common';

/** What we must remember between /launch and /callback. Keyed by `state`. */
export interface PreAuthRecord {
  iss: string;
  launch: string;
  codeVerifier: string; // PKCE secret: never leaves the server
  nonce: string;
  tokenEndpoint: string;
  jwksUri?: string;
  createdAt: number;
}

/**
 * Pre-auth records: 5-minute TTL, single use (take() deletes).
 * Practice: in memory. Real app: a shared store (e.g. ElastiCache) so any BFF copy can finish the login.
 */
@Injectable()
export class PreAuthStore {
  private readonly records = new Map<string, { record: PreAuthRecord; expiresAt: number }>();

  save(state: string, record: PreAuthRecord, ttlMs: number): void {
    this.sweep();
    this.records.set(state, { record, expiresAt: Date.now() + ttlMs });
  }

  /** Returns the record once, then forgets it. Unknown or expired -> undefined. */
  take(state: string): PreAuthRecord | undefined {
    const entry = this.records.get(state);
    this.records.delete(state);
    if (!entry || entry.expiresAt <= Date.now()) return undefined;
    return entry.record;
  }

  private sweep() {
    const now = Date.now();
    for (const [k, v] of this.records) if (v.expiresAt <= now) this.records.delete(k);
  }
}
