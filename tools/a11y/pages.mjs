// Shared helpers for the Playwright + axe page checks in packages/*/e2e/a11y.e2e.mjs.
import assert from 'node:assert/strict';
import path from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright';
import { preview } from 'vite';

// The axe-core tags for WCAG 2.2 Level AA: every A and AA success criterion
// from WCAG 2.0, 2.1 and 2.2.
export const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// The color schemes every page is checked in.
export const THEMES = ['light', 'dark'];

// Serves a package's production build (run `nx build` first) with `vite preview`
// on a free local port. Returns the base URL, including the Vite `base` path.
export async function startPreview(configFile) {
  const server = await preview({
    configFile,
    root: path.dirname(configFile),
    logLevel: 'error',
    preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false },
  });
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error(`vite preview did not report a URL for ${configFile}`);
  return { url, close: () => server.close() };
}

// Starts headless Chromium.
export function launchBrowser() {
  return chromium.launch({ headless: true });
}

// Formats one axe violation with the failing elements, so a CI log says what to fix.
function describeViolation(violation) {
  const nodes = violation.nodes.map((node) => {
    const summary = node.failureSummary
      ? `\n      ${node.failureSummary.split('\n').join('\n      ')}`
      : '';
    return `    ${node.target.join(' ')}${summary}`;
  });
  return [
    `${violation.id} (${violation.impact}): ${violation.help}`,
    ...nodes,
    `    ${violation.helpUrl}`,
  ].join('\n');
}

// Runs axe with the WCAG 2.2 AA rules, or only the axe rule IDs in `rules`, and fails on any
// violation. `exclude` takes CSS selectors to leave out; give every exclusion a comment with its
// reason at the call site.
export async function expectNoViolations(page, { exclude = [], rules } = {}) {
  let builder = new AxeBuilder({ page });
  builder = rules ? builder.withRules(rules) : builder.withTags(WCAG_22_AA_TAGS);
  for (const selector of exclude) builder = builder.exclude(selector);
  const { violations } = await builder.analyze();
  const checked = rules ? rules.join(', ') : 'WCAG 2.2 AA';
  assert.equal(
    violations.length,
    0,
    `axe found ${violations.length} ${checked} violation(s) on ${page.url()}:\n\n${violations
      .map(describeViolation)
      .join('\n\n')}`,
  );
}
