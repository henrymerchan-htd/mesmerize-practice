/**
 * Minimal FHIR R4 types: only the fields this project touches.
 * Full specs: https://hl7.org/fhir/R4/resourcelist.html
 */
export interface Coding {
  system?: string;
  code?: string;
  display?: string;
}

export interface CodeableConcept {
  coding?: Coding[];
  text?: string;
}

export interface Reference {
  reference?: string; // e.g. "Patient/123", "Binary/abc"
  display?: string;
}

export interface Attachment {
  contentType?: string;
  url?: string;
  title?: string;
}

export interface Resource {
  resourceType: string;
  id?: string;
}

export interface Patient extends Resource {
  resourceType: 'Patient';
  gender?: 'male' | 'female' | 'other' | 'unknown';
  birthDate?: string; // YYYY, YYYY-MM or YYYY-MM-DD
  name?: unknown; // PHI: never read past the gateway
  address?: unknown; // PHI
  telecom?: unknown; // PHI
}

export interface Condition extends Resource {
  resourceType: 'Condition';
  clinicalStatus?: CodeableConcept;
  code?: CodeableConcept;
  subject?: Reference;
}

export interface Encounter extends Resource {
  resourceType: 'Encounter';
  status?: string;
  class?: Coding;
  period?: { start?: string; end?: string };
}

export interface DocumentReference extends Resource {
  resourceType: 'DocumentReference';
  type?: CodeableConcept;
  content?: { attachment?: Attachment }[];
}

export interface DiagnosticReport extends Resource {
  resourceType: 'DiagnosticReport';
  code?: CodeableConcept;
  presentedForm?: Attachment[];
  media?: { link?: Reference }[];
}

export interface Bundle<T extends Resource = Resource> extends Resource {
  resourceType: 'Bundle';
  total?: number;
  entry?: { resource?: T }[];
}

/** Where and how to call FHIR for one request. Comes from the BFF session (iss + access token). */
export interface FhirContext {
  baseUrl: string;
  accessToken?: string;
}
