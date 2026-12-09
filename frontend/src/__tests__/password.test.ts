import { describe, it, expect } from 'vitest';
import { checkPasswordStrength } from '../utils/password';

describe('checkPasswordStrength', () => {
  it('marks short or simple passwords as weak and invalid', () => {
    const res = checkPasswordStrength('abc123');
    expect(res.minLength).toBe(false);
    expect(res.isValid).toBe(false);
    expect(res.level).toBe('weak');
  });

  it('marks 8+ char password missing special char as medium and invalid', () => {
    const res = checkPasswordStrength('Abcdef12');
    expect(res.minLength).toBe(true);
    expect(res.hasLower).toBe(true);
    expect(res.hasUpper).toBe(true);
    expect(res.hasNumber).toBe(true);
    expect(res.hasSpecial).toBe(false);
    expect(res.isValid).toBe(false);
    expect(res.level).toBe('medium');
  });

  it('marks 10+ char password passing all 5 checks as strong and valid', () => {
    const res = checkPasswordStrength('Str0ng!Pass');
    expect(res.passedCount).toBe(5);
    expect(res.isValid).toBe(true);
    expect(res.level).toBe('strong');
  });
});
