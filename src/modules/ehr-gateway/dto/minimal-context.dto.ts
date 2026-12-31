import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * The gateway's output shapes: the ONLY data that leaves the gateway.
 * Allow-list: IDs, codes with their code system, timestamps, coarse demographics.
 * Classes (not interfaces) so Swagger can document them.
 */
export class ClinicalCode {
  @ApiProperty({ example: 'http://snomed.info/sct', description: 'Code system URI (SNOMED CT or ICD-10-CM only)' })
  system: string;

  @ApiProperty({ example: '44054006', description: 'The code (44054006 = type 2 diabetes)' })
  code: string;
}

export class ConditionCodes {
  @ApiProperty({ example: 'a-1.E-48213' })
  patientId: string;

  @ApiProperty({ type: [ClinicalCode] })
  codes: ClinicalCode[];
}

export const AGE_BANDS = ['0-17', '18-39', '40-64', '65+', 'unknown'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export class Demographics {
  @ApiProperty({ enum: ['male', 'female', 'other', 'unknown'], example: 'male' })
  sex: 'male' | 'female' | 'other' | 'unknown';

  @ApiProperty({ enum: AGE_BANDS, example: '65+' })
  ageBand: AgeBand;
}

export class EncounterSummary {
  @ApiProperty({ example: '77120' })
  id: string;

  @ApiProperty({ example: 'finished' })
  status: string;

  @ApiPropertyOptional({ example: '2026-12-22T10:30:00Z' })
  start?: string;
}

export class ImageRef {
  @ApiProperty({ example: 'DocumentReference/abc', description: 'Used to fetch bytes into the session cache; never stored' })
  source: string;

  @ApiProperty({ example: 'image/jpeg' })
  contentType: string;
}
