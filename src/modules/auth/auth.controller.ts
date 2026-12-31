import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { authConfig, sessionConfig, type AuthConfig, type SessionConfig } from '../../config/configuration.js';
import { AuthService } from './auth.service.js';
import { SessionStore } from './session.store.js';

/**
 * The two URLs registered with the EHR:
 *   launch URL   -> GET /launch?iss=...&launch=...
 *   redirect URI -> GET /callback?code=...&state=...
 */
@ApiTags('auth (SMART launch)')
@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionStore,
    @Inject(authConfig.KEY) private readonly authCfg: AuthConfig,
    @Inject(sessionConfig.KEY) private readonly sessionCfg: SessionConfig,
  ) {}

  @Get('launch')
  @ApiOperation({ summary: 'EHR opens this with iss + launch. Redirects the browser to the EHR /authorize.' })
  @ApiQuery({ name: 'iss', example: 'https://launch.smarthealthit.org/v/r4/fhir' })
  @ApiQuery({ name: 'launch', example: 'eyJhIjoiMSJ9' })
  async launch(@Query('iss') iss: string, @Query('launch') launch: string, @Res() res: Response) {
    const authorizeUrl = await this.auth.startLaunch(iss, launch);
    res.redirect(302, authorizeUrl);
  }

  @Get('callback')
  @ApiExcludeEndpoint() // only the EHR calls this
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Res() res: Response,
  ) {
    const session = await this.auth.completeCallback({ code, state, error });
    res.cookie(this.sessionCfg.cookieName, session.id, this.cookieOptions(session.expiresAt - Date.now()));
    res.redirect(302, this.authCfg.afterLoginPath);
  }

  @Get('logout')
  @ApiOperation({ summary: 'End the BFF session (the app would also call this on "End session")' })
  logout(@Req() req: Request, @Res() res: Response) {
    const id = req.cookies?.[this.sessionCfg.cookieName] as string | undefined;
    if (id) this.sessions.destroy(id);
    res.clearCookie(this.sessionCfg.cookieName, this.cookieOptions());
    res.json({ ended: true });
  }

  private cookieOptions(maxAgeMs?: number): CookieOptions {
    const secure = this.sessionCfg.cookieSecure;
    return {
      httpOnly: true, // JS can't read it
      secure, // HTTPS only (localhost counts as secure in most browsers)
      sameSite: secure ? 'none' : 'lax', // 'none' is needed inside the athenaOne iframe
      partitioned: secure, // CHIPS: cookie kept only for the embedding site
      path: '/',
      ...(maxAgeMs ? { maxAge: maxAgeMs } : {}),
    };
  }
}
