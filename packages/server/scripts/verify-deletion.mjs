import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { identityHarness } from './identity-harness.mjs';
import { verifySharedDeletion } from './verify-shared-deletion.mjs';

const harness = await identityHarness();
const results = [];
process.env.VITE_LOCAL_IDENTITY = '1';
process.env.VITE_BASE_URL = '/';
const root = resolve('packages/app');
const vite = await createServer({
  root,
  configFile: join(root, 'vite.config.mts'),
  server: { host: '0.0.0.0', port: 0, open: false, hmr: false },
});
const browser = await chromium.launch({ headless: true });
try {
  await vite.listen();
  const address = vite.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Vite unavailable.');
  process.env.LOCAL_UI_ORIGIN = `http://host.docker.internal:${address.port}`;
  harness.compose('up', '-d', '--wait', '--wait-timeout', '90', 'app-a', 'app-b');
  await verifySharedDeletion({
    ...harness,
    browser,
    pass(message) {
      results.push(message);
      console.log(`PASS: ${message}`);
    },
  });
  await writeFile(
    join(harness.evidence, 'deletion-results.json'),
    JSON.stringify(
      {
        scope: 'deletion-only; original full compatibility suite not executed',
        providerBaseRevision: harness.run.revision,
        providerPatchSha256: harness.run.providerPatchSha256,
        results,
      },
      null,
      2,
    ),
  );
} catch (error) {
  await harness.failureEvidence();
  throw error;
} finally {
  await browser.close();
  await vite.close();
}
