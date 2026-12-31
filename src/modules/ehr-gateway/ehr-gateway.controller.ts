import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { FhirIdPipe } from '../../common/pipes/fhir-id.pipe.js';
import { ConditionCodes, Demographics, EncounterSummary, ImageRef } from './dto/minimal-context.dto.js';
import { EhrGatewayService } from './ehr-gateway.service.js';

/**
 * PRACTICE ONLY. In the real platform the gateway has no public HTTP routes:
 * the BFF calls it internally, and the patient ID comes from the SMART launch,
 * never from a URL the browser controls. We expose these to exercise Step 2.
 */
@ApiTags('ehr-gateway (practice)')
@ApiParam({ name: 'patientId', description: 'FHIR Patient id from the sandbox', example: 'a-1.E-48213' })
@ApiBadRequestResponse({ description: 'Invalid FHIR id' })
@ApiBadGatewayResponse({ description: 'FHIR server unreachable or returned an error' })
@Controller('practice/patients/:patientId')
export class EhrGatewayController {
  constructor(private readonly gateway: EhrGatewayService) {}

  @Get('codes')
  @ApiOperation({ summary: 'Active diagnosis codes only (SNOMED / ICD-10), no text' })
  @ApiOkResponse({ type: ConditionCodes })
  codes(@Param('patientId', FhirIdPipe) patientId: string) {
    return this.gateway.getActiveConditionCodes(patientId);
  }

  @Get('demographics')
  @ApiOperation({ summary: 'Sex and age band only, no name / address / birth date' })
  @ApiOkResponse({ type: Demographics })
  @ApiNotFoundResponse({ description: 'Patient not found' })
  demographics(@Param('patientId', FhirIdPipe) patientId: string) {
    return this.gateway.getDemographics(patientId);
  }

  @Get('encounters')
  @ApiOperation({ summary: 'Last 5 visits: id, status, start' })
  @ApiOkResponse({ type: [EncounterSummary] })
  encounters(@Param('patientId', FhirIdPipe) patientId: string) {
    return this.gateway.getRecentEncounters(patientId);
  }

  @Get('images')
  @ApiOperation({ summary: 'Image references (document/report + content type), no titles' })
  @ApiOkResponse({ type: [ImageRef] })
  images(@Param('patientId', FhirIdPipe) patientId: string) {
    return this.gateway.listImageRefs(patientId);
  }
}
