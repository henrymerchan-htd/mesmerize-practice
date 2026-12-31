import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module.js';
import { DevicesModule } from '../devices/devices.module.js';
import { DeviceApiController } from './device-api.controller.js';
import { DeviceChannelGateway } from './device-channel.gateway.js';
import { DeviceSessionsService } from './device-sessions.service.js';
import { DoorbellBus } from './doorbell.bus.js';

@Module({
  imports: [DevicesModule, ContentModule],
  controllers: [DeviceApiController],
  providers: [DeviceSessionsService, DoorbellBus, DeviceChannelGateway],
  exports: [DeviceSessionsService],
})
export class SessionsModule {}
