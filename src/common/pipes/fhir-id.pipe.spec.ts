import { BadRequestException } from '@nestjs/common';
import { FhirIdPipe } from './fhir-id.pipe.js';

describe('FhirIdPipe', () => {
  const pipe = new FhirIdPipe();

  it('accepts valid FHIR ids', () => {
    expect(pipe.transform('a-1.E-48213')).toBe('a-1.E-48213');
  });

  it('rejects ids with unsafe characters', () => {
    expect(() => pipe.transform('../Patient')).toThrow(BadRequestException);
    expect(() => pipe.transform('123?_format=xml')).toThrow(BadRequestException);
  });
});
