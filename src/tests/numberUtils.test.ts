import { describe, expect, test } from 'vitest';
import {
  formatNumber,
  formatNumberForDisplay,
  safeLog,
} from '../utils/numberUtils';

describe('formatNumberForDisplay', () => {
  test.each([
    [0, '0'],
    [123, '123'],
    [-12.5, '-12.5'],
    [1234567, '1234567'],
    [0.00001, '0.00001'],
  ])('shows %s as is when it fits', (number, expected) => {
    expect(formatNumberForDisplay(number)).toBe(expected);
  });

  test.each([
    [12345678, '1.23e+7'],
    [0.000012345, '1.23e-5'],
    [123456789012, '1.2e+11'],
    [-12345678, '-1.2e+7'],
  ])(
    'switches %s to exponential form when it does not fit',
    (number, expected) => {
      expect(formatNumberForDisplay(number)).toBe(expected);
    }
  );

  test('takes a custom maximum length', () => {
    expect(formatNumberForDisplay(12345, 5)).toBe('12345');
    expect(formatNumberForDisplay(123456, 5)).toBe('1e+5');
  });

  test('drops the fraction when even the exponent barely fits', () => {
    expect(formatNumberForDisplay(123456, 3)).toBe('1e+5');
  });

  test.each([12345678, 0.000012345, 123456789012, -12345678, -0.000012345])(
    'keeps %s within the maximum length, counting the leading digit and any minus sign',
    (number) => {
      expect(formatNumberForDisplay(number, 7)).toHaveLength(7);
    }
  );
});

describe('safeLog', () => {
  test.each([
    [1, 0],
    [100, 2],
    [0.01, -2],
  ])('gives log10(%s) = %s', (x, expected) => {
    expect(safeLog(x)).toBeCloseTo(expected);
  });

  test.each([0, -5, -Infinity])(
    'gives 0 for the non-positive value %s',
    (x) => {
      expect(safeLog(x)).toBe(0);
    }
  );
});

describe('formatNumber', () => {
  test.each([0, 7, -42, 123456789])('returns the integer %s unchanged', (n) => {
    expect(formatNumber(n)).toBe(n);
  });

  test.each([
    [1.23456, 2, 1.2],
    [1.23456, 4, 1.235],
    [-0.000123456, 2, -0.00012],
    [98765.4321, 2, 99000],
  ])('rounds %s to %s significant figures', (n, sigFigs, expected) => {
    expect(formatNumber(n, sigFigs)).toBe(expected);
  });

  test('defaults to 2 significant figures', () => {
    expect(formatNumber(3.14159)).toBe(3.1);
  });
});
