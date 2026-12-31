import { registerAs } from '@nestjs/config';

/** App-level settings. */
export const appConfig = registerAs('app', () => ({
  port: Number(process.env.PORT ?? 3000),
}));

/** FHIR server settings. In the real app the base URL comes from the SMART launch (`iss`), checked against an allow-list. */
export const fhirConfig = registerAs('fhir', () => ({
  baseUrl: process.env.FHIR_BASE_URL ?? 'https://r4.smarthealthit.org',
  timeoutMs: Number(process.env.FHIR_TIMEOUT_MS ?? 10000),
}));

export type FhirConfig = ReturnType<typeof fhirConfig>;

/**
 * SMART / OAuth client settings (Step 3).
 * Practice values: the token URL is Athena's preview endpoint, used only as the JWT `aud`; we don't call it yet.
 */
export const authConfig = registerAs('auth', () => ({
  clientId: process.env.SMART_CLIENT_ID ?? 'mesmerize-practice-client',
  tokenUrl: process.env.SMART_TOKEN_URL ?? 'https://api.preview.platform.athenahealth.com/oauth2/v1/token',
  signingAlg: process.env.SMART_SIGNING_ALG ?? 'RS384',
  keyDir: process.env.SMART_KEY_DIR ?? 'keys',
  assertionTtl: process.env.SMART_ASSERTION_TTL ?? '5m',

  // Step 4 — SMART EHR launch
  /** Allowed `iss` values. Exact match, or prefix match when the entry ends with "*". Real app: Athena prod + preview, exact. */
  allowedIss: (process.env.ALLOWED_ISS ?? 'https://launch.smarthealthit.org/v/r4/*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  redirectUri: process.env.SMART_REDIRECT_URI ?? 'http://localhost:3000/callback',
  scopes: process.env.SMART_SCOPES ?? 'launch openid fhirUser patient/Condition.rs patient/Patient.r patient/Encounter.r',
  /** Scopes we can't work without; checked against what the EHR actually granted. */
  requiredScopes: (process.env.SMART_REQUIRED_SCOPES ?? 'launch patient/Condition.rs').split(' ').filter(Boolean),
  /** 'private_key_jwt' (real) or 'none' (public client, only if a sandbox rejects the assertion). */
  clientAuth: (process.env.SMART_CLIENT_AUTH ?? 'private_key_jwt') as 'private_key_jwt' | 'none',
  preAuthTtlMs: 5 * 60 * 1000,
  afterLoginPath: '/app',
}));

/** BFF session settings (Step 4). */
export const sessionConfig = registerAs('session', () => ({
  cookieName: process.env.SESSION_COOKIE_NAME ?? 'mz_session',
  /** Secure cookies work on http://localhost in Chrome/Edge/Firefox. Set false only if your browser drops them locally. */
  cookieSecure: (process.env.SESSION_COOKIE_SECURE ?? 'true') === 'true',
  /** 32-byte key, base64. Practice stand-in for a KMS key. Missing = random key per start (sessions lost on restart). */
  encryptionKey: process.env.SESSION_ENCRYPTION_KEY ?? '',
}));

export type SessionConfig = ReturnType<typeof sessionConfig>;

export type AuthConfig = ReturnType<typeof authConfig>;

/**
 * Step 5 — exam room screens (practice registry) and the device channel.
 * DEVICES = "serial:room:secret,..." . Real app: serials from Salesforce/registry, secrets from device enrollment.
 */
export const devicesConfig = registerAs('devices', () => ({
  devices: (process.env.DEVICES ?? 'R9-TS-0331:Exam 3:exam3-secret,R9-TS-0332:Exam 4:exam4-secret')
    .split(',')
    .map((entry) => entry.trim().split(':'))
    .filter((parts) => parts.length === 3)
    .map(([serial, room, secret]) => ({ serial, room, secret })),
  longPollTimeoutMs: Number(process.env.LONG_POLL_TIMEOUT_MS ?? 25_000),
}));

export type DevicesConfig = ReturnType<typeof devicesConfig>;
