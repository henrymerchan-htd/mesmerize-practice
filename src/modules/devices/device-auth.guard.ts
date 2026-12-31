import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { DeviceRegistryService, type Device } from './device-registry.service.js';

export type RequestWithDevice = Request & { device?: Device };

/**
 * Device login for the device API: `Authorization: Basic base64(serial:secret)`.
 * Real app: the Touchscreen App's own device credential (round 2 question R9 decides where the secret comes from).
 */
@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(private readonly registry: DeviceRegistryService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithDevice>();
    const header = req.get('authorization') ?? '';
    const [scheme, encoded] = header.split(' ');
    if (scheme?.toLowerCase() !== 'basic' || !encoded) throw new UnauthorizedException('Device credentials required');
    const decoded = Buffer.from(encoded, 'base64').toString('utf8');
    const i = decoded.indexOf(':');
    const device = this.registry.verify(decoded.slice(0, i), decoded.slice(i + 1));
    if (!device) throw new UnauthorizedException('Unknown device or wrong secret');
    req.device = device;
    return true;
  }
}
