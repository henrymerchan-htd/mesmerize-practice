import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/** FHIR logical ids: letters, digits, '-' and '.', 1 to 64 characters (FHIR R4 `id` datatype). */
const FHIR_ID = /^[A-Za-z0-9\-.]{1,64}$/;

@Injectable()
export class FhirIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!FHIR_ID.test(value)) {
      throw new BadRequestException('Invalid FHIR id');
    }
    return value;
  }
}
