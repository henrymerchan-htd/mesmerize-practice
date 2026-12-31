import { hasScope } from './scopes.util.js';

describe('hasScope', () => {
  it('matches exact, v1 and wildcard spellings', () => {
    expect(hasScope(['patient/Condition.rs'], 'patient/Condition.rs')).toBe(true);
    expect(hasScope(['patient/Condition.read'], 'patient/Condition.rs')).toBe(true);
    expect(hasScope(['patient/*.read'], 'patient/Condition.rs')).toBe(true);
  });
  it('does not mix contexts or resources', () => {
    expect(hasScope(['user/Condition.read'], 'patient/Condition.rs')).toBe(false);
    expect(hasScope(['patient/Patient.read'], 'patient/Condition.rs')).toBe(false);
    expect(hasScope([], 'launch')).toBe(false);
  });
});
