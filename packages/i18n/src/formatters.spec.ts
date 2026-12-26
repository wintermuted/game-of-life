import { describe, expect, test } from 'vitest';
import { createFormatters } from './formatters';

describe('createFormatters', () => {
  test('formats numbers with the language rather than the default locale', () => {
    expect(createFormatters('en').formatNumber(1234567.5)).toBe('1,234,567.5');
    expect(createFormatters('de').formatNumber(1234567.5)).toBe('1.234.567,5');
  });

  test('writes negative zero as 0, without a sign', () => {
    expect(createFormatters('en').formatNumber(-0)).toBe('0');
    expect(createFormatters('es').formatNumber(-0)).toBe('0');
    expect(createFormatters('en').formatNumber(-1)).toBe('-1');
  });

  test('formats dates in the medium style unless told otherwise', () => {
    const date = new Date(2026, 0, 5, 12);
    expect(createFormatters('en').formatDate(date)).toBe('Jan 5, 2026');
    expect(createFormatters('es').formatDate(date)).toBe('5 ene 2026');
    expect(createFormatters('en').formatDate(date, { month: 'long' })).toBe('January');
  });

  test('keeps a time in the time zone it is tied to and labels it', () => {
    const noonUtc = Date.UTC(2026, 0, 5, 12);
    expect(
      createFormatters('en').formatDate(noonUtc, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'America/New_York',
        timeZoneName: 'short',
      }),
    ).toBe('7:00 AM EST');
  });

  test('formats relative times and lists', () => {
    expect(createFormatters('en').formatRelativeTime(-1, 'day')).toBe('yesterday');
    expect(createFormatters('es').formatRelativeTime(-3, 'hour')).toBe('hace 3 horas');
    expect(createFormatters('en').formatList(['a', 'b', 'c'])).toBe('a, b, and c');
    expect(createFormatters('es').formatList(['a', 'b', 'c'])).toBe('a, b y c');
  });

  test('falls back to the base language for a pseudo-locale', () => {
    expect(createFormatters('en-XA').formatNumber(1234.5)).toBe('1,234.5');
  });
});
