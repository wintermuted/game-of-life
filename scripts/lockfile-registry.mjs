#!/usr/bin/env node
// Keeps package-lock.json portable: every registry tarball must resolve from the public npm registry.
// Usage: node scripts/lockfile-registry.mjs [--check] [path/to/package-lock.json ...]
import { readFileSync, writeFileSync } from 'node:fs';

const PUBLIC = 'https://registry.npmjs.org/';
// Other tarball sources that are allowed as-is: the company's own GitHub release downloads.
const ALLOWED = [PUBLIC, 'https://github.com/wintermuted/'];
const args = process.argv.slice(2);
const check = args.includes('--check');
const files = args.filter((arg) => !arg.startsWith('--'));
if (files.length === 0) files.push('package-lock.json');

let failed = false;
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const lock = JSON.parse(text);
  const offenders = [];
  let rewritten = 0;
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    const url = entry?.resolved;
    if (typeof url !== 'string' || !/^https?:\/\//.test(url) || ALLOWED.some((prefix) => url.startsWith(prefix))) continue;
    // Registry tarballs end in "<name>/-/<file>.tgz", where <name> may be scoped.
    const match = url.match(/\/((?:@[^/]+\/)?[^/@][^/]*\/-\/[^/]+\.tgz)$/);
    if (check || !match) {
      offenders.push(`${key || '(root)'}: ${url}`);
      continue;
    }
    entry.resolved = PUBLIC + match[1];
    rewritten += 1;
  }
  if (rewritten > 0) {
    const eol = text.endsWith('\n') ? '\n' : '';
    writeFileSync(file, JSON.stringify(lock, null, 2) + eol);
    console.log(`${file}: rewrote ${rewritten} resolved URL(s) to ${PUBLIC}`);
  }
  if (offenders.length > 0) {
    failed = true;
    console.error(`${file}: ${offenders.length} resolved URL(s) don't use an allowed source (${ALLOWED.join(', ')})`);
    for (const line of offenders.slice(0, 20)) console.error(`  ${line}`);
    if (offenders.length > 20) console.error(`  ...and ${offenders.length - 20} more`);
    if (check) console.error('Run "npm run lockfile:normalize" and commit the result.');
  } else if (rewritten === 0) {
    console.log(`${file}: all resolved URLs use allowed sources`);
  }
}
process.exit(failed ? 1 : 0);
