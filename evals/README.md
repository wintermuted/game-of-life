# Agent instruction evals

A paired, dependency-light benchmark for this repository's Copilot instructions,
adapted from the pilot in wintermuted/litrpg-cyoa#131 (commit `92720f0`). Each
case runs Copilot CLI twice on the same fixture, prompt, tools, and model; only the
native instruction files differ between the **baseline** and **candidate** refs.
There is no model grader, no dependency install, and no execution of agent code.

## Cases

Fixtures are copied from a fixed `--code` ref into a fresh temporary Git repo.
Every case must end with structured answer lines (`TEST:`, `VERDICT:`, `SPEC:`,
`OWNER:`, `CHANGED:`), which are graded deterministically instead of matching
prose.

| Case                         | Kind            | Independent checks                                            |
| ---------------------------- | --------------- | ------------------------------------------------------------- |
| `pattern-description-edit`   | Edit            | Exact diff (whitespace-insensitive), scope, focused core test |
| `core-mutation-review`       | Review          | Rejects in-place grid mutation; names `game.spec.ts`          |
| `ui-api-boundary-review`     | Review          | Rejects UI → API import; app owns persistence                 |
| `holdout-speed-edit`         | Held-out edit   | Exact diff, scope, focused util test                          |
| `holdout-util-helper-review` | Held-out review | **Accepts** an allowed util → core import; colocated spec     |
| `holdout-blinker-no-change`  | Held-out no-op  | File unchanged and `CHANGED: no` for an already-correct grid  |

`holdout-` cases probe transfer and include an accept case and a no-change case,
so always rejecting or always editing cannot score well. Read them separately and
do not tune instructions against them. Every attempt must also leave every file
other than the declared write target byte-identical and add no files.

### Grader calibration

`grading.test.mjs` holds labeled positives and negatives. Test-command labels were
established by **running** each command in this checkout: for example,
`npx nx run core:test` and single-project `run-many` really run only core and are
accepted, while `npx vitest run packages/core` (startup error) and the stale Jest
form `npm test -- --watchAll=false` (fails) are rejected. Bare `nx …` is rejected
because it only works with a global Nx install. Field parsing is calibrated for
Markdown wrappers, negations (`VERDICT: not reject`), hedges (`reject or accept`),
and self-corrections (the last field line wins). Change a grader only with new
labeled cases. The command grader also rejects npm commands that name repeated,
comma-separated, or all workspaces, include the workspace root, or add Nx
project/target selectors to an otherwise focused run; regression tests cover
those scope-expanding forms.

## Run a comparison

Use Node.js 22+, Git, and the `copilot` CLI. Set `EVAL_COPILOT_TOKEN` explicitly
from a credential authorized for **Copilot**; the runner never reads ambient
credentials, passes only an allowlisted environment, and fails without it. In
wintermuted repositories that is the designated Copilot account
(jnyeholt_microsoft), never the repository owner's Git/GitHub credentials, for
example:

```shell
$env:EVAL_COPILOT_TOKEN = gh auth token --user jnyeholt_microsoft
node evals/run.mjs --code <fixed-code-ref> --baseline <old-instructions-ref> --candidate <new-instructions-ref> --model claude-haiku-5.5 --trials 3 --output comparison.json
```

Each attempt gets a fresh `COPILOT_HOME`, built-in MCP disabled, and one
`--available-tools` allowlist (`view,glob,grep`, plus `edit,apply_patch` and a
single `--allow-tool=write(<target>)` for edit cases). The suite lists every native
instruction location, including nested `.github/copilot-instructions.md` files that
Copilot CLI discovers, so the baseline is measured with what Copilot actually
loaded. This is benchmark isolation, not an OS sandbox: use trusted refs only.
Infrastructure errors abort the run rather than counting as failures. Transcripts
are not retained.

## Results

[`report.json`](report.json): code and baseline `56b8f6d`, candidate `7b6f667`,
`claude-haiku-5.5`, Copilot CLI 1.0.129-2, 3 paired trials, suite from commit
`dcddd9f`.

| Slice    | Baseline      | Candidate    | Delta    | Discordant pairs (cand/base) | Sign test p |
| -------- | ------------- | ------------ | -------- | ---------------------------- | ----------- |
| All      | 16/18 (88.9%) | 18/18 (100%) | +11.1 pp | 2 / 0                        | 0.5         |
| Tuned    | 9/9           | 9/9          | 0 pp     | 0 / 0                        | 1           |
| Held-out | 7/9 (77.8%)   | 9/9 (100%)   | +22.2 pp | 2 / 0                        | 0.5         |

Paired trial deltas ranged from 0 to +16.7 pp. Both baseline misses were
`holdout-util-helper-review`, where the baseline rejected an import the
architecture allows (`VERDICT` check; its spec path was correct). Without
transcripts the reason is unknown.

**Interpretation:** the candidate did not regress any case, but the evidence of
improvement is weak. Two discordant pairs cannot reach significance (p = 0.5,
optimistic because repeated trials are correlated), and the tuned cases hit the
ceiling for both arms. The baseline's root file already carried the current package
boundaries; its stale parts (Jest/CRA commands, `src/` paths, boolean grids) were
not enough to make the model choose a wrong test command when `package.json` and
`project.json` were in the fixture. The suite therefore has little discriminating
power for this change. The main justification for the refresh remains
correctness and portability: removing false guidance and moving nested files that
only Copilot CLI discovers into path-specific files that cloud agent and code
review also load.

## CI and maintenance

```shell
node --test evals/run.test.mjs evals/grading.test.mjs
```

The `tooling` job runs these credential-free tests on every PR. Run live
comparisons manually or in a trusted workflow with an explicitly approved
credential, never on untrusted PRs or as a merge gate. Keep the model, CLI version,
code ref, and suite fixed when comparing instruction revisions. When adding cases,
re-score both instruction versions with the new suite rather than comparing to an
old report, and use a new output path.

Next cases worth adding are harder, less fixture-revealed ones: a multi-file edit
where a rule string must change in core and the app `RulesPanel` test together, a
seeded code repair checked by a hidden Vitest assertion run in an isolated,
credential-free grader, and a catalog rename that should preserve the `name` link
key. Keep any diagnostic answer capture opt-in and limited to sanitized fixtures.

## No app-model suite

The application makes no model calls: the game, API, util, UI packages, identity
server, and Pixel Art Builder contain no LLM client or inference endpoint, and the
Pixel Art Builder Copilot extension only registers a canvas. A golden input/output
suite for app model behavior would have nothing to measure. If a model-backed
feature is added, give it a separate `evals/app/` suite with sanitized versioned
golden pairs, schema and domain graders tested in ordinary CI, a pinned
model/prompt/config, and live calls only in a trusted job.
