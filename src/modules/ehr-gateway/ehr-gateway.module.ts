import { Module } from '@nestjs/common';
import { FhirModule } from '../fhir/fhir.module.js';
import { EhrGatewayController } from './ehr-gateway.controller.js';
import { EhrGatewayService } from './ehr-gateway.service.js';

@Module({
  imports: [FhirModule],
  controllers: [EhrGatewayController],
  providers: [EhrGatewayService],
  exports: [EhrGatewayService],
})
export class EhrGatewayModule {}
