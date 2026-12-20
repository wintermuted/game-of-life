import { spawnSync } from 'node:child_process';
import { parseJson, requireEvidence } from './contracts.js';

// Use the runner's standard ZIP/CRC implementation; never extract or execute artifact files.
const script = `
import io, json, sys, zipfile
def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("ambiguous JSON")
        result[key] = value
    return result
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:
    entries = archive.infolist()
    if len(entries) != 1:
        raise ValueError("one evidence file required")
    entry = entries[0]
    if entry.filename != "evidence.json" or entry.file_size > 16384 or entry.flag_bits & 1:
        raise ValueError("unexpected evidence file")
    content = archive.read(entry)
    json.loads(content, object_pairs_hook=unique)
    sys.stdout.buffer.write(content)
`;

/**
 * Reads the single `evidence.json` file from a workflow artifact ZIP archive and parses it.
 *
 * The archive is read by a Python subprocess with a 5-second timeout. It must contain exactly
 * one unencrypted `evidence.json` of at most 16 KiB with no duplicate JSON keys. Files are
 * never extracted to disk or executed.
 *
 * @param bytes - The archive contents, at most 64 KiB.
 * @returns The parsed JSON value.
 * @throws `Error` if the archive is too large, invalid, ambiguous or Python is unavailable.
 */
export function artifactJson(bytes: Buffer): unknown {
  requireEvidence(bytes.length <= 65536, 'Evidence archive exceeds the fixed size limit.');
  const result = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', script], {
    input: bytes,
    timeout: 5000,
    maxBuffer: 32768,
  });
  requireEvidence(
    !result.error && result.status === 0,
    'Evidence archive is invalid, ambiguous, oversized or unavailable; no fallback is permitted.',
  );
  return parseJson(result.stdout.toString('utf8'));
}
