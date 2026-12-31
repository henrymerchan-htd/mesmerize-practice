import { PreAuthStore, type PreAuthRecord } from './pre-auth.store.js';

const record: PreAuthRecord = {
  iss: 'https://ehr.test/fhir',
  launch: 'abc',
  codeVerifier: 'verifier',
  nonce: 'nonce',
  tokenEndpoint: 'https://ehr.test/token',
  createdAt: 0,
};

describe('PreAuthStore', () => {
  afterEach(() => vi.useRealTimers());

  it('returns a record once (single use)', () => {
    const store = new PreAuthStore();
    store.save('state-1', record, 60_000);
    expect(store.take('state-1')).toEqual(record);
    expect(store.take('state-1')).toBeUndefined(); // replayed callback
  });

  it('forgets records after the TTL', () => {
    vi.useFakeTimers();
    const store = new PreAuthStore();
    store.save('state-2', record, 5 * 60_000);
    vi.advanceTimersByTime(5 * 60_000 + 1);
    expect(store.take('state-2')).toBeUndefined();
  });

  it('returns undefined for unknown states', () => {
    expect(new PreAuthStore().take('nope')).toBeUndefined();
  });
});
