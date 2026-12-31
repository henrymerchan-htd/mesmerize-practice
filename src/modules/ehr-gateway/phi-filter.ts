import type { Condition, DiagnosticReport, DocumentReference, Encounter, Patient } from '../fhir/types/fhir.types.js';
import type { AgeBand, ClinicalCode, Demographics, EncounterSummary, ImageRef } from './dto/minimal-context.dto.js';

/** Code systems the gateway lets through. Anything else is dropped. */
export const ALLOWED_CODE_SYSTEMS = new Set<string>([
  'http://snomed.info/sct',
  'http://hl7.org/fhir/sid/icd-10-cm',
]);

/**
 * Condition -> codes only. Builds NEW objects with allowed fields
 * (never copies the resource and deletes "bad" fields).
 * Drops code.text, display, notes, everything else.
 */
export function toClinicalCodes(conditions: Condition[]): ClinicalCode[] {
  const seen = new Set<string>();
  const out: ClinicalCode[] = [];
  for (const condition of conditions) {
    for (const coding of condition.code?.coding ?? []) {
      if (!coding.system || !coding.code || !ALLOWED_CODE_SYSTEMS.has(coding.system)) continue;
      const key = `${coding.system}|${coding.code}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ system: coding.system, code: coding.code });
    }
  }
  return out;
}

/** Patient -> sex + age band only. Name, address, telecom, exact birthDate never leave. */
export function toDemographics(patient: Patient, today: Date = new Date()): Demographics {
  return {
    sex: patient.gender ?? 'unknown',
    ageBand: ageBand(patient.birthDate, today),
  };
}

export function ageBand(birthDate: string | undefined, today: Date = new Date()): AgeBand {
  if (!birthDate || !/^\d{4}/.test(birthDate)) return 'unknown';
  const [y, m = '01', d = '01'] = birthDate.split('-');
  const birth = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  if (age < 0) return 'unknown';
  if (age < 18) return '0-17';
  if (age < 40) return '18-39';
  if (age < 65) return '40-64';
  return '65+';
}

export function toEncounterSummaries(encounters: Encounter[]): EncounterSummary[] {
  return encounters
    .filter((e): e is Encounter & { id: string } => Boolean(e.id))
    .map((e) => ({ id: e.id, status: e.status ?? 'unknown', start: e.period?.start }));
}

const IMAGE_TYPES = /^(image\/|application\/dicom)/;

/** Reports/documents -> image references only (no titles, descriptions or conclusions). */
export function toImageRefs(docs: DocumentReference[], reports: DiagnosticReport[]): ImageRef[] {
  const refs: ImageRef[] = [];
  for (const doc of docs) {
    for (const c of doc.content ?? []) {
      const type = c.attachment?.contentType;
      if (doc.id && type && IMAGE_TYPES.test(type)) refs.push({ source: `DocumentReference/${doc.id}`, contentType: type });
    }
  }
  for (const report of reports) {
    for (const form of report.presentedForm ?? []) {
      if (report.id && form.contentType && IMAGE_TYPES.test(form.contentType)) {
        refs.push({ source: `DiagnosticReport/${report.id}`, contentType: form.contentType });
      }
    }
  }
  return refs;
}
