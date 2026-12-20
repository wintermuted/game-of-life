import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { test } from "node:test";

const root = resolve(import.meta.dirname, "..");
const fixtures = join(root, "tools", "fixtures", "jsdoc-lint");
const location = (file, line) => `${relative(fixtures, file).replaceAll("\\", "/")}:${line}`;
const ruleCodes = new Set([
  "jsdoc-js(require-jsdoc)",
  "jsdoc-scope(exported-constants)",
  "jsdoc-scope(write-only-setters)",
]);

test("the JSDoc rules report exactly the fixture lines marked `// flagged`", async () => {
  const result = spawnSync(
    process.execPath,
    [
      join(root, "node_modules", "oxlint", "bin", "oxlint"),
      "-c",
      ".oxlintrc.jsdoc.json",
      "-A",
      "all",
      "-f",
      "json",
      fixtures,
    ],
    { cwd: root, encoding: "utf8" },
  );
  const { diagnostics } = JSON.parse(result.stdout);

  // Plugin crashes and parse errors also arrive as diagnostics and would hide missed reports.
  const otherDiagnostics = diagnostics.filter(({ code }) => !ruleCodes.has(code));
  assert.deepEqual(otherDiagnostics, []);

  // A line reported by two rules appears twice, so double reports fail too.
  const reported = diagnostics
    .map(({ filename, labels }) => location(resolve(root, filename), labels[0].span.line))
    .sort();
  const marked = [];
  for (const entry of await readdir(fixtures, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    (await readFile(file, "utf8")).split(/\r?\n/).forEach((text, index) => {
      if (text.trimEnd().endsWith("// flagged")) marked.push(location(file, index + 1));
    });
  }
  assert.deepEqual(reported, marked.sort());
});
