import { DeviceRegistryService } from './device-registry.service.js';

describe('DeviceRegistryService', () => {
  const registry = new DeviceRegistryService({ devices: [{ serial: 'R9-TS-0331', room: 'Exam 3', secret: 'exam3-secret' }], longPollTimeoutMs: 1 });

  it('needs serial AND the right secret', () => {
    expect(registry.verify('R9-TS-0331', 'exam3-secret')).toEqual({ serial: 'R9-TS-0331', room: 'Exam 3' });
    expect(registry.verify('R9-TS-0331', 'wrong')).toBeUndefined();
    expect(registry.verify('R9-TS-0331', undefined)).toBeUndefined();
    expect(registry.verify('unknown', 'exam3-secret')).toBeUndefined();
  });
});
