import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { WebSocket } from 'ws';
import { DeviceRegistryService } from '../devices/device-registry.service.js';
import { DeviceSessionsService } from './device-sessions.service.js';
import { DoorbellBus } from './doorbell.bus.js';

type DeviceSocket = WebSocket & { serial?: string; unsubscribe?: () => void; helloTimer?: NodeJS.Timeout };

/**
 * The doorbell channel: one WebSocket endpoint for all screens (not a port per device).
 *   screen -> { "event": "hello", "data": { "serial": "...", "secret": "..." } }
 *   server -> { "type": "state",    "sessionId": "...", "version": 7, "state": "session" }   (on every hello)
 *   server -> { "type": "doorbell", "sessionId": "...", "version": 8, "state": "session" }   (on every change)
 * Messages never carry content or patient data: the screen fetches GET /devices/me/session.
 * (In NestJS a "gateway" is a WebSocket handler; it is not our EHR gateway.)
 */
@WebSocketGateway({ path: '/devices/channel' })
export class DeviceChannelGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(DeviceChannelGateway.name);

  constructor(
    private readonly registry: DeviceRegistryService,
    private readonly sessions: DeviceSessionsService,
    private readonly bus: DoorbellBus,
  ) {}

  handleConnection(client: DeviceSocket) {
    // must say hello (authenticate) within 5 s
    client.helloTimer = setTimeout(() => client.close(4401, 'hello required'), 5000);
  }

  handleDisconnect(client: DeviceSocket) {
    clearTimeout(client.helloTimer);
    client.unsubscribe?.();
    if (client.serial) this.logger.log(`screen disconnected: ${client.serial}`);
  }

  @SubscribeMessage('hello')
  hello(@ConnectedSocket() client: DeviceSocket, @MessageBody() data: { serial?: string; secret?: string }) {
    const device = this.registry.verify(data?.serial, data?.secret);
    if (!device) {
      client.close(4401, 'unknown device');
      return;
    }
    clearTimeout(client.helloTimer);
    client.unsubscribe?.(); // a repeated hello replaces the old subscription
    client.serial = device.serial;
    client.unsubscribe = this.bus.subscribe(device.serial, (doorbell) => this.send(client, { type: 'doorbell', ...doorbell }));
    this.logger.log(`screen connected: ${device.serial} (${device.room})`);

    // State, not events: on every (re)connect, tell the screen where it should be now.
    const s = this.sessions.stateForDevice(device.serial);
    this.send(client, { type: 'state', sessionId: s.sessionId, version: s.version, state: s.state });
  }

  private send(client: DeviceSocket, msg: object) {
    if (client.readyState === client.OPEN) client.send(JSON.stringify(msg));
  }
}
