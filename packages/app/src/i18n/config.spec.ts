import { createFormatters } from '@game-of-life/i18n';
import { describe, expect, test } from 'vitest';
import './config';

describe('i18n config', () => {
  test('formats dates and numbers in the pseudo-locales unlike en-US outside production', () => {
    const date = new Date(2026, 11, 20, 15, 4);
    for (const locale of ['en-XA', 'en-Arab']) {
      const formatters = createFormatters(locale);
      expect(formatters.formatNumber(1234.5)).toBe('1’234.5');
      expect(formatters.formatDate(date)).toBe('20 Ḓḗƈ 2026');
    }
    expect(createFormatters('en').formatNumber(1234.5)).toBe('1,234.5');
  });
});
