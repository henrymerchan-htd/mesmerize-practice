import { Module } from '@nestjs/common';
import { FhirClientService } from './fhir-client.service.js';

@Module({
  providers: [FhirClientService],
  exports: [FhirClientService],
})
export class FhirModule {}
