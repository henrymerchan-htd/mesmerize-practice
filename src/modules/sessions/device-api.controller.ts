import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBasicAuth, ApiOperation, ApiQuery, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { devicesConfig, type DevicesConfig } from '../../config/configuration.js';
import { CurrentDevice } from '../devices/current-device.decorator.js';
import { DeviceAuthGuard } from '../devices/device-auth.guard.js';
import type { Device } from '../devices/device-registry.service.js';
import { DeviceSessionsService } from './device-sessions.service.js';

/** The API the Touchscreen App calls with its own device credential (never a user cookie). */
@ApiTags('device API (Touchscreen App)')
@ApiBasicAuth()
@ApiUnauthorizedResponse({ description: 'Unknown device or wrong secret' })
@UseGuards(DeviceAuthGuard)
@Controller('devices/me')
export class DeviceApiController {
  constructor(
    private readonly sessions: DeviceSessionsService,
    @Inject(devicesConfig.KEY) private readonly config: DevicesConfig,
  ) {}

  @Get('session')
  @ApiOperation({ summary: 'What this screen should show. With afterVersion: long-poll (waits up to ~25 s for a newer version).' })
  @ApiQuery({ name: 'afterVersion', required: false, example: 3 })
  session(@CurrentDevice() device: Device, @Query('afterVersion') afterVersion?: string) {
    if (afterVersion === undefined) return this.sessions.stateForDevice(device.serial);
    const v = Number(afterVersion);
    if (!Number.isInteger(v) || v < 0) throw new BadRequestException('afterVersion must be a non-negative integer');
    return this.sessions.waitForChange(device.serial, v, this.config.longPollTimeoutMs);
  }

  @Post('session/ack')
  @HttpCode(200)
  @ApiOperation({ summary: 'Screen confirms it applied a version' })
  ack(@CurrentDevice() device: Device, @Body() body: { sessionId?: string; version?: number }) {
    if (typeof body?.sessionId !== 'string' || typeof body?.version !== 'number') {
      throw new BadRequestException('sessionId (string) and version (number) are required');
    }
    return this.sessions.ack(device.serial, body.sessionId, body.version);
  }
}
