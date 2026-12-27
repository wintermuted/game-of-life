import { createFormatters } from '@game-of-life/i18n';
import { describe, expect, test } from 'vitest';
import './config';

describe('i18n config', () => {
  test('formats dates and numbers in the pseudo-locales unlike en-US outside production', () => {
    const date = new Date(2026, 11, 20, 15, 4);
    const enXA = createFormatters('en-XA');
    expect(enXA.formatNumber(1234.5)).toBe('1’234.5');
    expect(enXA.formatDate(date)).toBe('20 Ḓḗƈ 2026');
    // en-Arab groups digits with a narrow no-break space and writes the month right to left.
    const enArab = createFormatters('en-Arab');
    expect(enArab.formatNumber(1234.5)).toBe('1\u202F234.5');
    expect(enArab.formatDate(date)).toBe('20 \u061C\u202EḒḗƈ\u202C\u061C 2026');
    expect(createFormatters('en').formatNumber(1234.5)).toBe('1,234.5');
  });
});
