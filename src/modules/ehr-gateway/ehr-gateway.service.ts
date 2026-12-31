import { Injectable } from '@nestjs/common';
import { FhirClientService } from '../fhir/fhir-client.service.js';
import type { Condition, DiagnosticReport, DocumentReference, Encounter, FhirContext, Patient } from '../fhir/types/fhir.types.js';
import type { ConditionCodes, Demographics, EncounterSummary, ImageRef } from './dto/minimal-context.dto.js';
import { toClinicalCodes, toDemographics, toEncounterSummaries, toImageRefs } from './phi-filter.js';

/**
 * The only door to the EHR. Every method returns the minimal context
 * (IDs + codes + coarse values), never raw FHIR resources.
 */
@Injectable()
export class EhrGatewayService {
  constructor(private readonly fhir: FhirClientService) {}

  async getActiveConditionCodes(patientId: string, ctx?: FhirContext): Promise<ConditionCodes> {
    const bundle = await this.fhir.search<Condition>(
      'Condition',
      { patient: patientId, 'clinical-status': 'active' },
      ctx,
    );
    const conditions = (bundle.entry ?? []).flatMap((e) => (e.resource ? [e.resource] : []));
    return { patientId, codes: toClinicalCodes(conditions) };
  }

  async getDemographics(patientId: string, ctx?: FhirContext): Promise<Demographics> {
    const patient = await this.fhir.read<Patient>('Patient', patientId, ctx);
    return toDemographics(patient);
  }

  async getRecentEncounters(patientId: string, ctx?: FhirContext): Promise<EncounterSummary[]> {
    const bundle = await this.fhir.search<Encounter>('Encounter', { patient: patientId, _sort: '-date', _count: '5' }, ctx);
    return toEncounterSummaries((bundle.entry ?? []).flatMap((e) => (e.resource ? [e.resource] : [])));
  }

  async listImageRefs(patientId: string, ctx?: FhirContext): Promise<ImageRef[]> {
    const [docs, reports] = await Promise.all([
      this.fhir.search<DocumentReference>('DocumentReference', { patient: patientId, _count: '20' }, ctx),
      this.fhir.search<DiagnosticReport>('DiagnosticReport', { patient: patientId, _count: '20' }, ctx),
    ]);
    const unwrap = <T>(b: { entry?: { resource?: T }[] }) => (b.entry ?? []).flatMap((e) => (e.resource ? [e.resource] : []));
    return toImageRefs(unwrap(docs), unwrap(reports));
  }
}
