import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { RequestWithDevice } from './device-auth.guard.js';

/** The screen authenticated by DeviceAuthGuard. */
export const CurrentDevice = createParamDecorator((_d: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest<RequestWithDevice>().device;
});
