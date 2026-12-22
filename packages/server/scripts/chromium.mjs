import { chromium } from 'playwright';

/**
 * Starts headless Chromium for the identity browser checks.
 *
 * When `PLAYWRIGHT_WS_ENDPOINT` is set, connects to that Playwright server instead. CI serves
 * Chromium from the pinned Playwright image that way, so the runner never installs Chromium's
 * system libraries through apt.
 *
 * @returns The browser. Closing it also ends a server connection.
 */
export function launchChromium() {
  const endpoint = process.env.PLAYWRIGHT_WS_ENDPOINT;
  return endpoint ? chromium.connect(endpoint) : chromium.launch({ headless: true });
}
