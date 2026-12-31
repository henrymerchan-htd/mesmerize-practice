import { createLocalJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';
import { authConfig, type AuthConfig } from '../../config/configuration.js';
import { ClientAssertionService } from './client-assertion.service.js';
import { SigningKeyService } from './signing-key.service.js';

describe('ClientAssertionService', () => {
  // Start from the real defaults so new config fields don't break this test; override what matters here.
  const config: AuthConfig = {
    ...authConfig(),
    clientId: 'test-client',
    tokenUrl: 'https://auth.example.test/oauth2/v1/token',
    signingAlg: 'RS384',
    keyDir: '/nonexistent', // forces a temporary in-memory key
    assertionTtl: '5m',
  };

  let keys: SigningKeyService;
  let service: ClientAssertionService;

  beforeAll(async () => {
    keys = new SigningKeyService(config);
    await keys.onModuleInit();
    service = new ClientAssertionService(config, keys);
  });

  it('signs a JWT that verifies with our public JWKS (what Athena does)', async () => {
    const jwt = await service.create();
    const jwks = createLocalJWKSet({ keys: [keys.jwk] });

    const { payload } = await jwtVerify(jwt, jwks, {
      issuer: 'test-client',
      audience: 'https://auth.example.test/oauth2/v1/token',
      algorithms: ['RS384'],
    });

    expect(payload.sub).toBe('test-client');
    expect(payload.jti).toBeTypeOf('string');
    expect(payload.exp! - payload.iat!).toBe(300);
  });

  it('puts alg, kid and typ in the header', async () => {
    const header = decodeProtectedHeader(await service.create());
    expect(header).toEqual({ alg: 'RS384', kid: keys.kid, typ: 'JWT' });
  });

  it('uses a new jti every time (single use)', async () => {
    const a = (await import('jose')).decodeJwt(await service.create());
    const b = (await import('jose')).decodeJwt(await service.create());
    expect(a.jti).not.toBe(b.jti);
  });

  it('publishes only the public part of the key', () => {
    expect(keys.jwk).not.toHaveProperty('d');
    expect(keys.jwk).toMatchObject({ kty: 'RSA', use: 'sig', alg: 'RS384', kid: keys.kid });
  });
});
