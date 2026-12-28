/**
 * The path that playwright.config.ts's servers serve the app under. It isn't a domain root, so
 * these checks cover a build under a path, and the page scans, which serve the default build,
 * cover one at the root.
 */
export const BASE_PATH = '/base-path/';
