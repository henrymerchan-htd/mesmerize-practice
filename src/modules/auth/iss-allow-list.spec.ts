import { isAllowedIss } from './iss-allow-list.js';

describe('isAllowedIss', () => {
  const list = ['https://api.platform.athenahealth.com/fhir/r4', 'https://launch.smarthealthit.org/v/r4/*'];

  it('accepts exact matches (with or without trailing slash)', () => {
    expect(isAllowedIss('https://api.platform.athenahealth.com/fhir/r4', list)).toBe(true);
    expect(isAllowedIss('https://api.platform.athenahealth.com/fhir/r4/', list)).toBe(true);
  });

  it('accepts prefix matches for entries ending in *', () => {
    expect(isAllowedIss('https://launch.smarthealthit.org/v/r4/sim/eyJhIjoiMSJ9/fhir', list)).toBe(true);
  });

  it('rejects look-alikes, http and garbage', () => {
    expect(isAllowedIss('https://api.platform.athenahealth.com.evil.test/fhir/r4', list)).toBe(false);
    expect(isAllowedIss('http://launch.smarthealthit.org/v/r4/fhir', list)).toBe(false);
    expect(isAllowedIss('not a url', list)).toBe(false);
  });
});
