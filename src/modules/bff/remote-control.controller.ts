import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiPreconditionFailedResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentSession } from '../auth/current-session.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { BffSession } from '../auth/session.store.js';
import { ContentCatalogService } from '../content/content-catalog.service.js';
import type { DeviceSession } from '../sessions/device-session.types.js';
import { DeviceSessionsService } from '../sessions/device-sessions.service.js';
import { ChangeSessionDto, PushContentDto } from './remote-control.dto.js';

/**
 * The In-chart app's remote control. Cookie session only; POST/PATCH also need X-CSRF-Token.
 * Every response carries ETag: "<version>"; changes send it back as If-Match.
 */
@ApiTags('bff (remote control)')
@ApiCookieAuth('mz_session')
@ApiHeader({ name: 'X-CSRF-Token', required: false, description: 'Required on POST/PATCH (from GET /api/context)' })
@UseGuards(SessionGuard)
@Controller('api')
export class RemoteControlController {
  constructor(
    private readonly sessions: DeviceSessionsService,
    private readonly catalog: ContentCatalogService,
  ) {}

  @Get('devices')
  @ApiOperation({ summary: 'Exam room screens: free / this-encounter / busy' })
  devices(@CurrentSession() bff: BffSession) {
    return this.sessions.listDevices(bff);
  }

  @Get('content')
  @ApiOperation({ summary: 'The library (practice catalog)' })
  content() {
    return this.catalog.list().map(({ id, type, title }) => ({ id, type, title }));
  }

  @Post('device-sessions')
  @ApiOperation({ summary: 'Push content to a screen (first push opens a device session; later pushes add versions)' })
  @ApiConflictResponse({ description: 'Screen in use by another visit' })
  push(@CurrentSession() bff: BffSession, @Body() body: PushContentDto, @Res({ passthrough: true }) res: Response) {
    if (typeof body?.deviceSerial !== 'string' || typeof body?.contentItemId !== 'string') {
      throw new BadRequestException('deviceSerial and contentItemId are required');
    }
    return this.view(this.sessions.push(bff, body.deviceSerial, body.contentItemId), res);
  }

  @Patch('device-sessions/:id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Change what the screen shows, or end the session. Needs If-Match: "<version>".' })
  @ApiHeader({ name: 'If-Match', required: true, example: '"3"' })
  @ApiPreconditionFailedResponse({ description: 'Stale version: someone changed it first' })
  change(
    @CurrentSession() bff: BffSession,
    @Param('id') id: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() body: ChangeSessionDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const version = Number((ifMatch ?? '').replace(/[W/"]/g, ''));
    if (!ifMatch || !Number.isInteger(version)) throw new BadRequestException('If-Match header with the current version is required');
    const action =
      body?.action === 'end'
        ? ({ type: 'end' } as const)
        : body?.action === 'show' && typeof body.contentItemId === 'string'
          ? ({ type: 'show', contentItemId: body.contentItemId } as const)
          : undefined;
    if (!action) throw new BadRequestException("action must be 'end', or 'show' with contentItemId");
    return this.view(this.sessions.change(bff, id, version, action), res);
  }

  @Get('device-sessions/:id')
  @ApiOperation({ summary: 'Status: current version and what the screen has confirmed ("Now playing")' })
  get(@CurrentSession() bff: BffSession, @Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    return this.view(this.sessions.get(bff, id), res);
  }

  private view(ds: DeviceSession, res: Response) {
    res.setHeader('ETag', `"${ds.version}"`);
    const item = ds.contentItemId ? this.catalog.find(ds.contentItemId) : undefined;
    return {
      deviceSessionId: ds.id,
      room: ds.room,
      state: ds.state,
      version: ds.version,
      ackedVersion: ds.ackedVersion ?? null,
      nowPlaying: ds.state === 'active' && ds.ackedVersion === ds.version ? item?.title ?? null : null,
      content: item ? { id: item.id, type: item.type, title: item.title } : null,
    };
  }
}
