import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { RequestWithSession } from './session.guard.js';

/** Injects the session loaded by SessionGuard: handler(@CurrentSession() session: BffSession) */
export const CurrentSession = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest<RequestWithSession>().bffSession;
});
