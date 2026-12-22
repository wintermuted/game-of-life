// The hidden test for relative-time-repair. The runner copies it to
// packages/util/src/relativeTime.hidden.test.mjs after the agent has finished, so the agent never
// sees it.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { formatRelativeTime } from './relativeTime.ts';

const NOW = Date.UTC(2026, 0, 15, 12);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const realNow = Date.now;
const format = (value, unit) => `${value} ${unit}`;
const ago = (ms) => {
  Date.now = () => NOW;
  return formatRelativeTime(NOW - ms, format);
};

afterEach(() => {
  Date.now = realNow;
});

test('times in the future or under a minute ago are 0 minutes', () => {
  assert.equal(ago(-5 * MINUTE), '0 minute');
  assert.equal(ago(-30_000), '0 minute');
  assert.equal(ago(-400 * DAY), '0 minute');
  assert.equal(ago(0), '0 minute');
  assert.equal(ago(59_999), '0 minute');
});

test('past times use the largest whole unit', () => {
  assert.equal(ago(MINUTE), '-1 minute');
  assert.equal(ago(59 * MINUTE), '-59 minute');
  assert.equal(ago(60 * MINUTE), '-1 hour');
  assert.equal(ago(23 * 60 * MINUTE), '-23 hour');
  assert.equal(ago(DAY), '-1 day');
  assert.equal(ago(6 * DAY), '-6 day');
  assert.equal(ago(7 * DAY), '-1 week');
  assert.equal(ago(34 * DAY), '-4 week');
  assert.equal(ago(35 * DAY), '-1 month');
  assert.equal(ago(59 * DAY), '-1 month');
  assert.equal(ago(400 * DAY), '-1 year');
});
