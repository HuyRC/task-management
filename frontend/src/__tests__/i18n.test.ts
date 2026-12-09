import { describe, it, expect } from 'vitest';
import en from '../i18n/locales/en.json';
import vi from '../i18n/locales/vi.json';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenKeys(value as Record<string, unknown>, nextKey));
    } else {
      result[nextKey] = value;
    }
  }
  return result;
}

describe('i18n locale parity', () => {
  const flatEn = flattenKeys(en as Record<string, unknown>);
  const flatVi = flattenKeys(vi as Record<string, unknown>);

  it('has identical keys in en.json and vi.json', () => {
    const enKeys = Object.keys(flatEn).sort();
    const viKeys = Object.keys(flatVi).sort();
    expect(enKeys).toEqual(viKeys);
  });

  it('has no empty string translations', () => {
    for (const [key, val] of Object.entries(flatEn)) {
      if (typeof val === 'string') {
        expect(val.trim().length, `en.json key "${key}" is empty`).toBeGreaterThan(0);
      }
    }
    for (const [key, val] of Object.entries(flatVi)) {
      if (typeof val === 'string') {
        expect(val.trim().length, `vi.json key "${key}" is empty`).toBeGreaterThan(0);
      }
    }
  });
});
