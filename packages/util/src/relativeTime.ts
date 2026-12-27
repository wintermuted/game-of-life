/**
 * Formats how long ago a time was, such as "5 minutes ago", using a localized formatter.
 *
 * Uses the largest whole unit that fits: minutes under an hour, hours under a day, days under a
 * week, weeks under five weeks, then 30-day months until a full 365-day year, so 360 to 364 days
 * ago is 12 months, then years. Times less than a minute ago, or in the future, are formatted as
 * `0` minutes.
 *
 * @param timestamp - The time to describe, in milliseconds since the Unix epoch.
 * @param i18nRelativeFormatter - Formats a value and unit, such as `Intl.RelativeTimeFormat`'s
 * `format`. It receives a negative value for times in the past.
 * @returns The formatter's output.
 */
export function formatRelativeTime(
  timestamp: number,
  i18nRelativeFormatter: (value: number, unit: Intl.RelativeTimeFormatUnit) => string,
): string {
  const elapsedMs = Date.now() - timestamp;
  const elapsedMinutes = Math.floor(elapsedMs / 60000);

  if (elapsedMinutes < 1) return i18nRelativeFormatter(0, 'minute');
  if (elapsedMinutes < 60) return i18nRelativeFormatter(-elapsedMinutes, 'minute');

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return i18nRelativeFormatter(-elapsedHours, 'hour');

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) return i18nRelativeFormatter(-elapsedDays, 'day');

  const elapsedWeeks = Math.floor(elapsedDays / 7);
  if (elapsedWeeks < 5) return i18nRelativeFormatter(-elapsedWeeks, 'week');

  const elapsedMonths = Math.floor(elapsedDays / 30);
  if (elapsedDays < 365) return i18nRelativeFormatter(-elapsedMonths, 'month');

  const elapsedYears = Math.floor(elapsedDays / 365);
  return i18nRelativeFormatter(-elapsedYears, 'year');
}
