import { Module } from '@nestjs/common';
import { DeviceAuthGuard } from './device-auth.guard.js';
import { DeviceRegistryService } from './device-registry.service.js';

@Module({
  providers: [DeviceRegistryService, DeviceAuthGuard],
  exports: [DeviceRegistryService, DeviceAuthGuard],
})
export class DevicesModule {}
