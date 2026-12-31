import { ConflictException, Injectable, NotFoundException, PreconditionFailedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { BffSession } from '../auth/session.store.js';
import { ContentCatalogService } from '../content/content-catalog.service.js';
import { DeviceRegistryService } from '../devices/device-registry.service.js';
import { DoorbellBus } from './doorbell.bus.js';
import type { DeviceSession, DeviceState, EncounterSession } from './device-session.types.js';

export type DeviceStatus = 'free' | 'this-encounter' | 'busy';

/**
 * Remote control as "desired state over commands":
 * the clinician writes what a screen SHOULD show (a new version); the screen converges on the latest version.
 * Practice: in memory. Real app: Postgres `sessions` schema (encounter_session, device_session, session_content).
 */
@Injectable()
export class DeviceSessionsService {
  private readonly encounters = new Map<string, EncounterSession>(); // by bffSessionId
  private readonly deviceSessions = new Map<string, DeviceSession>(); // by id
  private readonly activeByDevice = new Map<string, string>(); // serial -> device session id
  private readonly versionByDevice = new Map<string, number>(); // serial -> latest version

  constructor(
    private readonly registry: DeviceRegistryService,
    private readonly catalog: ContentCatalogService,
    private readonly bus: DoorbellBus,
  ) {}

  /** Screens with their status as seen from this visit (busy screens can't be used). */
  listDevices(bff: BffSession) {
    const mine = this.encounters.get(bff.id)?.id;
    return this.registry.list().map((d) => {
      const ds = this.activeSession(d.serial);
      const status: DeviceStatus = !ds ? 'free' : ds.encounterSessionId === mine ? 'this-encounter' : 'busy';
      return {
        serial: d.serial,
        room: d.room,
        status,
        ...(status === 'this-encounter' ? { deviceSessionId: ds!.id, version: ds!.version } : {}),
      };
    });
  }

  /**
   * POST: first push to a screen opens a device session (new version);
   * a push to a screen this visit already uses just adds a version.
   */
  push(bff: BffSession, deviceSerial: string, contentItemId: string): DeviceSession {
    const device = this.registry.find(deviceSerial);
    if (!device) throw new NotFoundException('Unknown screen');
    if (!this.catalog.find(contentItemId)) throw new NotFoundException('Unknown content item');

    const encounter = this.encounterFor(bff);
    const current = this.activeSession(deviceSerial);
    if (current && current.encounterSessionId !== encounter.id) {
      throw new ConflictException(`${device.room} is in use by another visit`);
    }

    const ds: DeviceSession =
      current ??
      ({
        id: randomUUID(),
        encounterSessionId: encounter.id,
        deviceSerial,
        room: device.room,
        state: 'active',
        version: 0,
        startedAt: Date.now(),
      } satisfies DeviceSession);

    ds.contentItemId = contentItemId;
    this.bump(ds);
    this.deviceSessions.set(ds.id, ds);
    this.activeByDevice.set(deviceSerial, ds.id);
    return ds;
  }

  /** PATCH with If-Match: rejects a change based on an old version (412). */
  change(bff: BffSession, deviceSessionId: string, ifMatch: number, action: { type: 'show'; contentItemId: string } | { type: 'end' }) {
    const ds = this.mine(bff, deviceSessionId);
    if (ds.state === 'ended') throw new ConflictException('Session already ended');
    if (ifMatch !== ds.version) throw new PreconditionFailedException(`Version is ${ds.version}, not ${ifMatch}: reload and retry`);

    if (action.type === 'show') {
      if (!this.catalog.find(action.contentItemId)) throw new NotFoundException('Unknown content item');
      ds.contentItemId = action.contentItemId;
    } else {
      ds.state = 'ended';
      ds.endedAt = Date.now();
      ds.endReason = 'end-button';
      this.activeByDevice.delete(ds.deviceSerial);
      // Step 7: queue the evidence note for this device session here
    }
    this.bump(ds);
    return ds;
  }

  get(bff: BffSession, deviceSessionId: string): DeviceSession {
    return this.mine(bff, deviceSessionId);
  }

  /** What the screen should show now. No patient data. */
  stateForDevice(serial: string): DeviceState {
    const version = this.versionByDevice.get(serial) ?? 0;
    const ds = this.activeSession(serial);
    if (!ds) return { state: 'passive', version };
    const item = this.catalog.find(ds.contentItemId!);
    return {
      state: 'session',
      version,
      sessionId: ds.id,
      content: item && { id: item.id, type: item.type, title: item.title, url: item.url, body: item.body },
    };
  }

  /** Long-poll: answer now if newer than afterVersion, else wait for a doorbell or the timeout. */
  async waitForChange(serial: string, afterVersion: number, timeoutMs: number): Promise<DeviceState> {
    const now = this.stateForDevice(serial);
    if (now.version > afterVersion) return now;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, timeoutMs);
      const unsubscribe = this.bus.subscribe(serial, done);
      function done() {
        clearTimeout(timer);
        unsubscribe();
        resolve();
      }
    });
    return this.stateForDevice(serial);
  }

  /** The screen confirms it applied a version ("Now playing on Exam 3"). */
  ack(serial: string, sessionId: string, version: number): { acked: boolean } {
    const ds = this.deviceSessions.get(sessionId);
    if (!ds || ds.deviceSerial !== serial) return { acked: false };
    ds.ackedVersion = Math.max(ds.ackedVersion ?? 0, version);
    return { acked: true };
  }

  private encounterFor(bff: BffSession): EncounterSession {
    let e = this.encounters.get(bff.id);
    if (!e) {
      e = { id: randomUUID(), bffSessionId: bff.id, patient: bff.patient, encounter: bff.encounter, provider: bff.fhirUser, createdAt: Date.now() };
      this.encounters.set(bff.id, e);
    }
    return e;
  }

  private mine(bff: BffSession, id: string): DeviceSession {
    const ds = this.deviceSessions.get(id);
    const mine = this.encounters.get(bff.id)?.id;
    if (!ds || ds.encounterSessionId !== mine) throw new NotFoundException('Device session not found');
    return ds;
  }

  private activeSession(serial: string): DeviceSession | undefined {
    const id = this.activeByDevice.get(serial);
    return id ? this.deviceSessions.get(id) : undefined;
  }

  /** New version + ring the doorbell. */
  private bump(ds: DeviceSession) {
    const v = (this.versionByDevice.get(ds.deviceSerial) ?? 0) + 1;
    this.versionByDevice.set(ds.deviceSerial, v);
    ds.version = v;
    this.bus.publish(ds.deviceSerial, { sessionId: ds.id, version: v, state: ds.state === 'active' ? 'session' : 'passive' });
  }
}
