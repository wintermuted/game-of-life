const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');

function lockedPlaywrightVersion(lockfile = path.join(root, 'package-lock.json')) {
  return JSON.parse(readFileSync(lockfile, 'utf8')).packages['node_modules/playwright'].version;
}

// CI runs browsers from this image, which already has the matching browsers and their system
// libraries, so no job installs them through apt.
function playwrightImage(version = lockedPlaywrightVersion()) {
  return `mcr.microsoft.com/playwright:v${version}-noble`;
}

// Run inside the image: fails unless the installed Playwright is the lockfile's and the image
// has the Chromium build that version launches.
function main() {
  const locked = lockedPlaywrightVersion();
  const installed = require(require.resolve('playwright/package.json', { paths: [root] })).version;
  const { chromium } = require(require.resolve('playwright', { paths: [root] }));
  const executable = chromium.executablePath();
  console.log(`Playwright ${installed} installed; lockfile ${locked}; Chromium ${executable}`);
  if (installed !== locked)
    throw new Error(`Run npm ci: Playwright ${installed} is not ${locked}.`);
  if (!existsSync(executable)) {
    throw new Error(
      `This container has no Chromium for Playwright ${locked}. Use ${playwrightImage(locked)}.`,
    );
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
module.exports = { lockedPlaywrightVersion, playwrightImage };
