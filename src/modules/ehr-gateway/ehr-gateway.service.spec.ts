import { Test } from '@nestjs/testing';
import { FhirClientService } from '../fhir/fhir-client.service.js';
import { EhrGatewayService } from './ehr-gateway.service.js';

describe('EhrGatewayService', () => {
  const fhir = { search: vi.fn(), read: vi.fn() };
  let service: EhrGatewayService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [EhrGatewayService, { provide: FhirClientService, useValue: fhir }],
    }).compile();
    service = moduleRef.get(EhrGatewayService);
  });

  it('asks for active conditions and returns codes only', async () => {
    fhir.search.mockResolvedValue({
      resourceType: 'Bundle',
      entry: [
        {
          resource: {
            resourceType: 'Condition',
            code: { text: 'free text', coding: [{ system: 'http://snomed.info/sct', code: '44054006', display: 'x' }] },
          },
        },
      ],
    });

    const result = await service.getActiveConditionCodes('a-1.E-48213');

    expect(fhir.search).toHaveBeenCalledWith('Condition', { patient: 'a-1.E-48213', 'clinical-status': 'active' }, undefined);
    expect(result).toEqual({ patientId: 'a-1.E-48213', codes: [{ system: 'http://snomed.info/sct', code: '44054006' }] });
  });

  it('handles an empty bundle', async () => {
    fhir.search.mockResolvedValue({ resourceType: 'Bundle' });
    await expect(service.getActiveConditionCodes('p1')).resolves.toEqual({ patientId: 'p1', codes: [] });
  });
});
