import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CurrentSession } from '../auth/current-session.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { SessionStore, type BffSession } from '../auth/session.store.js';
import { Demographics, ClinicalCode } from '../ehr-gateway/dto/minimal-context.dto.js';
import { EhrGatewayService } from '../ehr-gateway/ehr-gateway.service.js';
import type { FhirContext } from '../fhir/types/fhir.types.js';

/**
 * The BFF API the In-chart app calls with its cookie only.
 * Patient, encounter and FHIR address come from the session (the SMART launch), never from the request.
 */
@ApiTags('bff (in-chart app API)')
@ApiCookieAuth('mz_session')
@ApiUnauthorizedResponse({ description: 'No session: relaunch from the chart' })
@UseGuards(SessionGuard)
@Controller('api')
export class InChartController {
  constructor(
    private readonly gateway: EhrGatewayService,
    private readonly sessions: SessionStore,
  ) {}

  @Get('context')
  @ApiOperation({ summary: 'What the app needs to know about its session (no patient data, no token)' })
  context(@CurrentSession() session: BffSession) {
    return {
      hasPatient: Boolean(session.patient),
      hasEncounter: Boolean(session.encounter),
      scopes: session.scopes,
      expiresAt: new Date(session.expiresAt).toISOString(),
      csrfToken: session.csrfToken, // sent back as X-CSRF-Token on POST/PATCH/DELETE
    };
  }

  @Get('codes')
  @ApiOperation({ summary: 'Active diagnosis codes for the launched patient (via the gateway)' })
  @ApiOkResponse({ type: [ClinicalCode] })
  async codes(@CurrentSession() session: BffSession) {
    const { codes } = await this.gateway.getActiveConditionCodes(session.patient, this.fhirContext(session));
    return { codes }; // patient id stays on the server
  }

  @Get('demographics')
  @ApiOperation({ summary: 'Sex + age band for the launched patient' })
  @ApiOkResponse({ type: Demographics })
  demographics(@CurrentSession() session: BffSession) {
    return this.gateway.getDemographics(session.patient, this.fhirContext(session));
  }

  /** Session -> where/how the gateway calls FHIR. The token is decrypted only here, per request. */
  private fhirContext(session: BffSession): FhirContext {
    return { baseUrl: session.iss, accessToken: this.sessions.accessToken(session.id) };
  }
}
