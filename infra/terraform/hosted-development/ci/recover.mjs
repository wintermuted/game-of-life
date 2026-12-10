import { readFileSync, writeFileSync } from 'node:fs';
import { cleanupRecovery, decryptRecovery } from './recovery.mjs';

try {
  if (process.argv[2] === 'cleanup') {
    if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RECOVERY_UPLOAD_OUTCOME !== 'success')
      throw new Error('Cleanup requires a successful ciphertext artifact upload.');
    cleanupRecovery(process.env.RECOVERY_DIRECTORY, process.env.RECOVERY_FILE, {
      runnerTemp: process.env.RUNNER_TEMP,
      runId: process.env.GITHUB_RUN_ID,
    });
  } else {
    if (process.env.GITHUB_ACTIONS === 'true' || process.argv.length !== 5)
      throw new Error(
        'Use offline: node recover.mjs <encrypted-envelope.json> <private-key.pem> <new-output.tfstate>.',
      );
    const bytes = decryptRecovery(
      JSON.parse(readFileSync(process.argv[2], 'utf8')),
      readFileSync(process.argv[3], 'utf8'),
    );
    writeFileSync(process.argv[4], bytes, { flag: 'wx', mode: 0o600 });
    console.log(
      'Recovered state written to the new private output file. Do not apply; review lineage and restore ownership with the operator.',
    );
  }
} catch {
  console.error(
    'Recovery operation failed; no state or key contents were logged. Preserve all recovery files and check key, envelope integrity and paths.',
  );
  process.exitCode = 1;
}
