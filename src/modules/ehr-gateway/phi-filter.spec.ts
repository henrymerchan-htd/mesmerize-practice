import type { Condition, Patient } from '../fhir/types/fhir.types.js';
import { ageBand, toClinicalCodes, toDemographics } from './phi-filter.js';

describe('phi-filter', () => {
  const diabetes: Condition = {
    resourceType: 'Condition',
    id: 'c1',
    code: {
      text: 'Type 2 diabetes, pt reports skipping metformin', // PHI-ish free text
      coding: [
        { system: 'http://snomed.info/sct', code: '44054006', display: 'Diabetes mellitus type 2' },
        { system: 'http://hl7.org/fhir/sid/icd-10-cm', code: 'E11.9' },
        { system: 'http://example.org/local-codes', code: 'XYZ' },
      ],
    },
  };

  it('keeps only system + code from allowed code systems', () => {
    expect(toClinicalCodes([diabetes])).toEqual([
      { system: 'http://snomed.info/sct', code: '44054006' },
      { system: 'http://hl7.org/fhir/sid/icd-10-cm', code: 'E11.9' },
    ]);
  });

  it('never leaks text or display', () => {
    const json = JSON.stringify(toClinicalCodes([diabetes]));
    expect(json).not.toContain('metformin');
    expect(json).not.toContain('Diabetes mellitus');
  });

  it('removes duplicate codes across conditions', () => {
    expect(toClinicalCodes([diabetes, diabetes])).toHaveLength(2);
  });

  it('reduces a patient to sex + age band', () => {
    const patient: Patient = {
      resourceType: 'Patient',
      id: 'p1',
      gender: 'male',
      birthDate: '1961-04-03',
      name: [{ family: 'Pérez', given: ['Juan'] }],
      address: [{ city: 'Springfield' }],
    };
    const result = toDemographics(patient, new Date('2026-12-29T00:00:00Z'));
    expect(result).toEqual({ sex: 'male', ageBand: '65+' });
    expect(JSON.stringify(result)).not.toContain('Pérez');
  });

  it('computes age bands around birthdays', () => {
    const today = new Date('2026-06-15T00:00:00Z');
    expect(ageBand('2008-06-16', today)).toBe('0-17'); // turns 18 tomorrow
    expect(ageBand('2008-06-15', today)).toBe('18-39');
    expect(ageBand('1961', today)).toBe('65+');
    expect(ageBand(undefined, today)).toBe('unknown');
  });
});
