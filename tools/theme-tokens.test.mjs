import { strict as assert } from 'node:assert';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
const theme = join(root, 'node_modules', '@wintermuted', 'ui-theme');
const skipped = new Set(['node_modules', 'build', 'dist', 'coverage', 'storybook-static']);

async function* filesUnder(directory, extensions) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!skipped.has(entry.name)) yield* filesUnder(path, extensions);
    } else if (extensions.some((extension) => entry.name.endsWith(extension))) {
      yield path;
    }
  }
}

// A `var()` naming a token the theme doesn't define makes the whole declaration invalid, so the
// browser silently drops a background, color or shadow instead of reporting an error.
test('every --wm- custom property the packages use is one @wintermuted/ui-theme defines', async () => {
  const defined = new Set();
  for await (const file of filesUnder(theme, ['.css'])) {
    for (const [, name] of (await readFile(file, 'utf8')).matchAll(/(--wm-[\w-]+)\s*:/g)) {
      defined.add(name);
    }
  }
  assert.ok(defined.size > 0, `found no --wm- custom properties under ${theme}`);

  const undefinedUses = [];
  for await (const file of filesUnder(join(root, 'packages'), ['.css', '.ts', '.tsx', '.html'])) {
    const lines = (await readFile(file, 'utf8')).split('\n');
    lines.forEach((line, index) => {
      for (const [, name] of line.matchAll(/var\(\s*(--wm-[\w-]+)/g)) {
        if (defined.has(name)) continue;
        undefinedUses.push(`${relative(root, file).replaceAll('\\', '/')}:${index + 1} ${name}`);
      }
    });
  }
  assert.deepEqual(undefinedUses, []);
});
