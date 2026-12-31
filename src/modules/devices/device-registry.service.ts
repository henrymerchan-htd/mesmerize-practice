import { Inject, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { devicesConfig, type DevicesConfig } from '../../config/configuration.js';

export interface Device {
  serial: string; // the ID shared across Esper, TTV, Salesforce (the "username")
  room: string;
}

/**
 * Which screens exist, which room each is in, and device login (serial + secret).
 * Practice: from DEVICES in .env. Real app: `registry` schema (serial -> room) + per-device enrollment secret.
 */
@Injectable()
export class DeviceRegistryService {
  private readonly devices: Map<string, { room: string; secret: string }>;

  constructor(@Inject(devicesConfig.KEY) config: DevicesConfig) {
    this.devices = new Map(config.devices.map((d) => [d.serial, { room: d.room, secret: d.secret }]));
  }

  list(): Device[] {
    return [...this.devices].map(([serial, d]) => ({ serial, room: d.room }));
  }

  find(serial: string): Device | undefined {
    const d = this.devices.get(serial);
    return d ? { serial, room: d.room } : undefined;
  }

  /** Serial alone is not enough: a secret must match (constant-time). */
  verify(serial: unknown, secret: unknown): Device | undefined {
    if (typeof serial !== 'string' || typeof secret !== 'string') return undefined;
    const d = this.devices.get(serial);
    if (!d) return undefined;
    const a = Buffer.from(secret);
    const b = Buffer.from(d.secret);
    return a.length === b.length && timingSafeEqual(a, b) ? { serial, room: d.room } : undefined;
  }
}
