import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { sessionConfig, type SessionConfig } from '../../config/configuration.js';
import { SessionStore, type BffSession } from './session.store.js';

export type RequestWithSession = Request & { bffSession?: BffSession };

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Loads the BFF session from the cookie. No session -> 401 "please relaunch".
 * State-changing requests also need the X-CSRF-Token header (SameSite=None gives no CSRF protection).
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionStore,
    @Inject(sessionConfig.KEY) private readonly config: SessionConfig,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithSession>();
    const session = this.sessions.get(req.cookies?.[this.config.cookieName] as string | undefined);
    if (!session) throw new UnauthorizedException('Session expired or missing: please relaunch from the chart');

    if (!SAFE_METHODS.has(req.method) && req.get('x-csrf-token') !== session.csrfToken) {
      throw new ForbiddenException('Missing or invalid CSRF token');
    }
    req.bffSession = session;
    return true;
  }
}
