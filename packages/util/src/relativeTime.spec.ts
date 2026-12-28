import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { formatRelativeTime } from './relativeTime';

const NOW = Date.UTC(2026, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;

function format(value: number, unit: Intl.RelativeTimeFormatUnit): string {
  return `${value} ${unit}`;
}

describe('formatRelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test.each([
    [0, '0 minute'],
    [3 * DAY_MS, '-3 day'],
    [34 * DAY_MS, '-4 week'],
    [35 * DAY_MS, '-1 month'],
    [359 * DAY_MS, '-11 month'],
    [360 * DAY_MS, '-12 month'],
    [364 * DAY_MS, '-12 month'],
    [365 * DAY_MS, '-1 year'],
    [730 * DAY_MS, '-2 year'],
  ])('formats %i ms ago as %s', (elapsedMs, expected) => {
    expect(formatRelativeTime(NOW - elapsedMs, format)).toBe(expected);
  });
});
