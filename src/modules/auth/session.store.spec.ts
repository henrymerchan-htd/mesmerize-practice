import { SessionStore } from './session.store.js';

const config = { cookieName: 'mz_session', cookieSecure: true, encryptionKey: Buffer.alloc(32, 7).toString('base64') };

describe('SessionStore', () => {
  afterEach(() => vi.useRealTimers());

  it('stores the token encrypted and decrypts it on demand', () => {
    const store = new SessionStore(config);
    const s = store.create({ iss: 'https://ehr.test/fhir', patient: 'p1', scopes: ['launch'], expiresAt: Date.now() + 60_000 }, 'secret-token');

    expect(store.rawForTest(s.id)!.encryptedToken).not.toContain('secret-token');
    expect(JSON.stringify(store.get(s.id))).not.toContain('secret-token'); // public view has no token
    expect(store.accessToken(s.id)).toBe('secret-token');
  });

  it('gives each session an unguessable id and a CSRF token', () => {
    const store = new SessionStore(config);
    const data = { iss: 'x', patient: 'p', scopes: [], expiresAt: Date.now() + 60_000 };
    const a = store.create(data, 't');
    const b = store.create(data, 't');
    expect(a.id).not.toBe(b.id);
    expect(a.id.length).toBeGreaterThanOrEqual(43);
    expect(a.csrfToken).toBeTruthy();
  });

  it('expires with the access token', () => {
    vi.useFakeTimers();
    const store = new SessionStore(config);
    const s = store.create({ iss: 'x', patient: 'p', scopes: [], expiresAt: Date.now() + 60_000 }, 't');
    vi.advanceTimersByTime(60_001);
    expect(store.get(s.id)).toBeUndefined();
    expect(store.accessToken(s.id)).toBeUndefined();
  });
});
