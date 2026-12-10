import { describe, expect, it } from 'vitest';
import { formatRevenueByCurrency } from '../lib/revenue-format';

describe('formatRevenueByCurrency', () => {
  it('formats each currency independently without mixing totals', () => {
    expect(formatRevenueByCurrency([
      { currency: 'SAR', totalMinor: 12345 },
      { currency: 'USD', totalMinor: 800 },
    ])).toBe('SAR 123.45 · USD 8.00');
  });

  it('uses the currency-specific minor-unit precision', () => {
    expect(formatRevenueByCurrency([
      { currency: 'JPY', totalMinor: 1234 },
      { currency: 'KWD', totalMinor: 12345 },
    ])).toBe('JPY 1,234 · KWD 12.345');
  });

  it('shows an em dash when there is no revenue bucket', () => {
    expect(formatRevenueByCurrency([])).toBe('—');
    expect(formatRevenueByCurrency(undefined)).toBe('—');
  });

  it('does not render NaN for malformed amounts', () => {
    expect(formatRevenueByCurrency([{ currency: 'SAR', totalMinor: Number.NaN }])).toBe('SAR —');
  });
});
