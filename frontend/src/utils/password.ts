export interface PasswordCheckResult {
  minLength: boolean;
  hasLower: boolean;
  hasUpper: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  passedCount: number;
  isValid: boolean;
  level: 'weak' | 'medium' | 'strong';
}

export function checkPasswordStrength(password: string): PasswordCheckResult {
  const minLength = password.length >= 8;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  const checks = [minLength, hasLower, hasUpper, hasNumber, hasSpecial];
  const passedCount = checks.filter(Boolean).length;
  const isValid = passedCount === 5;

  let level: 'weak' | 'medium' | 'strong' = 'weak';
  if (isValid && password.length >= 10) {
    level = 'strong';
  } else if (passedCount >= 3 && minLength) {
    level = 'medium';
  }

  return {
    minLength,
    hasLower,
    hasUpper,
    hasNumber,
    hasSpecial,
    passedCount,
    isValid,
    level,
  };
}
