import { ConflictException, NotFoundException, PreconditionFailedException } from '@nestjs/common';
import type { BffSession } from '../auth/session.store.js';
import { ContentCatalogService } from '../content/content-catalog.service.js';
import { DeviceRegistryService } from '../devices/device-registry.service.js';
import { DeviceSessionsService } from './device-sessions.service.js';
import { DoorbellBus } from './doorbell.bus.js';

const bff = (id: string, patient = 'p-1'): BffSession => ({
  id, iss: 'https://ehr.test/fhir', patient, encounter: 'e-' + id, scopes: [], csrfToken: 'x', expiresAt: Date.now() + 60_000,
});

describe('DeviceSessionsService (remote control)', () => {
  let bus: DoorbellBus;
  let svc: DeviceSessionsService;
  const EXAM3 = 'R9-TS-0331';

  beforeEach(() => {
    bus = new DoorbellBus();
    const registry = new DeviceRegistryService({
      devices: [{ serial: EXAM3, room: 'Exam 3', secret: 's3' }, { serial: 'R9-TS-0332', room: 'Exam 4', secret: 's4' }],
      longPollTimeoutMs: 50,
    });
    svc = new DeviceSessionsService(registry, new ContentCatalogService(), bus);
  });

  it('first push opens a device session at version 1 and rings the doorbell', () => {
    const rings: unknown[] = [];
    bus.subscribe(EXAM3, (d) => rings.push(d));

    const ds = svc.push(bff('A'), EXAM3, 'video-t2d-intro');

    expect(ds.version).toBe(1);
    expect(ds.state).toBe('active');
    expect(rings).toEqual([{ sessionId: ds.id, version: 1, state: 'session' }]); // no content, no patient
  });

  it('a second push from the same visit adds a version to the same device session', () => {
    const a = svc.push(bff('A'), EXAM3, 'video-t2d-intro');
    const b = svc.push(bff('A'), EXAM3, 'model3d-pancreas');
    expect(b.id).toBe(a.id);
    expect(b.version).toBe(2);
  });

  it('a screen used by another visit is busy (409) and listed as busy', () => {
    svc.push(bff('A'), EXAM3, 'video-t2d-intro');
    expect(() => svc.push(bff('B', 'p-2'), EXAM3, 'video-t2d-intro')).toThrow(ConflictException);
    expect(svc.listDevices(bff('B', 'p-2')).find((d) => d.serial === EXAM3)?.status).toBe('busy');
    expect(svc.listDevices(bff('A')).find((d) => d.serial === EXAM3)?.status).toBe('this-encounter');
  });

  it('PATCH with a stale If-Match version is rejected (412)', () => {
    const ds = svc.push(bff('A'), EXAM3, 'video-t2d-intro'); // v1
    svc.change(bff('A'), ds.id, 1, { type: 'show', contentItemId: 'model3d-pancreas' }); // v2
    expect(() => svc.change(bff('A'), ds.id, 1, { type: 'show', contentItemId: 'article-healthy-eating' })).toThrow(PreconditionFailedException);
  });

  it('ending frees the screen and sends it back to passive', () => {
    const ds = svc.push(bff('A'), EXAM3, 'video-t2d-intro');
    svc.change(bff('A'), ds.id, ds.version, { type: 'end' });
    expect(svc.stateForDevice(EXAM3)).toEqual({ state: 'passive', version: 2 });
    expect(svc.listDevices(bff('B')).find((d) => d.serial === EXAM3)?.status).toBe('free');
  });

  it('versions only go up per screen, even across sessions', () => {
    const first = svc.push(bff('A'), EXAM3, 'video-t2d-intro'); // v1
    svc.change(bff('A'), first.id, 1, { type: 'end' }); // v2
    const next = svc.push(bff('B'), EXAM3, 'video-t2d-intro'); // v3
    expect(next.id).not.toBe(first.id);
    expect(next.version).toBe(3);
  });

  it('what the screen gets has content refs only', () => {
    svc.push(bff('A', 'secret-patient'), EXAM3, 'video-t2d-intro');
    const state = svc.stateForDevice(EXAM3);
    expect(state.content?.id).toBe('video-t2d-intro');
    expect(JSON.stringify(state)).not.toContain('secret-patient');
  });

  it("another visit can't read or change someone else's device session (404)", () => {
    const ds = svc.push(bff('A'), EXAM3, 'video-t2d-intro');
    expect(() => svc.get(bff('B'), ds.id)).toThrow(NotFoundException);
  });

  it('long-poll returns as soon as a new version exists, or after the timeout', async () => {
    const waiting = svc.waitForChange(EXAM3, 0, 5_000);
    svc.push(bff('A'), EXAM3, 'video-t2d-intro');
    await expect(waiting).resolves.toMatchObject({ state: 'session', version: 1 });

    const started = Date.now();
    await expect(svc.waitForChange(EXAM3, 1, 50)).resolves.toMatchObject({ version: 1 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(45);
  });

  it('ack records what the screen applied', () => {
    const ds = svc.push(bff('A'), EXAM3, 'video-t2d-intro');
    expect(svc.ack(EXAM3, ds.id, 1)).toEqual({ acked: true });
    expect(svc.get(bff('A'), ds.id).ackedVersion).toBe(1);
    expect(svc.ack('R9-TS-0332', ds.id, 1)).toEqual({ acked: false }); // another screen can't ack it
  });
});
