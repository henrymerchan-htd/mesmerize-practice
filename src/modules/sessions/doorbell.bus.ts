import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import type { Doorbell } from './device-session.types.js';

/**
 * Publish "screen X changed" to whoever holds that screen's connection.
 * Practice: an in-process EventEmitter. Real app: Redis/Valkey pub/sub (ElastiCache),
 * because the copy that saves the push may not be the copy holding the screen's socket.
 * Like Redis pub/sub it is at-most-once: a missed doorbell is fine, the screen re-fetches state.
 */
@Injectable()
export class DoorbellBus {
  private readonly emitter = new EventEmitter().setMaxListeners(0);

  publish(deviceSerial: string, doorbell: Doorbell): void {
    this.emitter.emit(`device:${deviceSerial}`, doorbell);
  }

  /** Returns an unsubscribe function. */
  subscribe(deviceSerial: string, listener: (doorbell: Doorbell) => void): () => void {
    const channel = `device:${deviceSerial}`;
    this.emitter.on(channel, listener);
    return () => this.emitter.off(channel, listener);
  }
}
