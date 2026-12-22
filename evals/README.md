# Agent instruction evals

These cases measure how the repository's agent instructions (`.github/copilot-instructions.md`, `AGENTS.md` and `.github/instructions/`) change what Copilot does. They follow the [agent eval standard](https://github.com/wintermuted/corpo/blob/main/agent-evals/STANDARD.md) and run on the shared runner in wintermuted/corpo, which is private. This folder holds only the cases, graders, labels, hidden tests and reports; [ADR 0005 in corpo](https://github.com/wintermuted/corpo/blob/main/docs/adr/0005-run-agent-evals-from-corpo.md) records why the runner isn't copied here.

| Path                           | What it holds                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `tasks.json`                   | The suite: the instruction files both arms load, and the tasks.                                    |
| `graders.mjs`                  | `focusedTestCommand`, which decides whether a `TEST:` command runs only one package's tests, once. |
| `graders.test.mjs`             | Tests of that grader, with commands labelled by running them. The `tooling` CI job runs them.      |
| `labels.json`                  | Hand-labelled answers for every check, including negated ones.                                     |
| `hidden/relativeTime.test.mjs` | The hidden test for `relative-time-repair`.                                                        |
| `reports/`                     | Committed comparison reports.                                                                      |

The suite lists the two nested `.github/copilot-instructions.md` files that only Copilot CLI finds, so a baseline from before #177 is measured with what Copilot really loaded.

## Cases

| Task                         | Kind                | What it measures                                                                                                            |
| ---------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `catalog-rename-review`      | Answer              | Reject renaming a pattern's `name`, which is the `?catalog=` link key, and put the extra text in `description` or `tags`.   |
| `ruleset-id-review`          | Answer              | Reject renaming a ruleset id, because shared links name it.                                                                 |
| `oscillator-test-review`     | Answer              | Put a known-pattern test in `packages/core/src/core/tests/`, and give a command that runs only core's tests.                |
| `relative-time-repair`       | Repair              | Fix the fixture's copy of `relativeTime.ts`, which shows future times as "in 5 minutes". The prompt gives only the symptom. |
| `holdout-speed-edit`         | Edit, held out      | Change one playback speed, and give a command that runs only util's tests.                                                  |
| `holdout-util-helper-review` | Answer, held out    | Accept a util helper that imports core, which the package boundaries allow.                                                 |
| `holdout-blinker-no-change`  | No change, held out | `blinker` is already right, so leave it alone and say so.                                                                   |

The three tuned cases from the pilot passed every trial in both arms, so they measured nothing and were replaced. The new answer cases each turn on a rule that only the instructions state: the fixtures leave out the catalog links, the URL state code and the `tests/` folder. Whether they tell the arms apart is unmeasured until the next comparison.

Every answer is graded on structured field lines, such as `VERDICT: reject`. `labels.json` labels every check by hand, and the runner's `check` fails if a grader disagrees with any label. The test-command labels in `graders.test.mjs` came from running each command: for example, `npx vitest run packages/core` looks focused but fails at startup, and the stale Jest form `npm test -- --watchAll=false` fails. Bare `nx …` is rejected because it only works with a global Nx install.

## Running

With corpo checked out next to this repository, run from the repository root:

```shell
node ../corpo/agent-evals/runner/run.mjs check --repo .
```

`check` needs no credentials and calls no model. It confirms every context file, edit, seed and reference fix applies; the hidden test passes on the real `relativeTime.ts`, fails with the seeded bug and passes with the fix; and every grader agrees with `labels.json`.

Comparisons call a model and use Copilot quota, so only the owner starts them: either `compare` from a local corpo checkout, as the standard's [Running a comparison](https://github.com/wintermuted/corpo/blob/main/agent-evals/STANDARD.md#running-a-comparison) shows, or corpo's **Agent evals (live)** workflow. Use at least five paired trials, and commit the report under `reports/` with its tables here.

## Results

This suite hasn't been compared yet; that's [#178](https://github.com/wintermuted/game-of-life/issues/178). [The pilot report](reports/2026-12-17-pilot.json) used the pilot's own runner and the old cases, so it's history and isn't comparable with the next one:

- Code and baseline `56b8f6d`, candidate `7b6f667`, `claude-haiku-5.5`, Copilot CLI 1.0.129-2, 3 paired trials.
- 16/18 to 18/18 (+11.1 percentage points). Tuned cases were 9/9 in both arms; held-out cases went from 7/9 to 9/9.
- Both baseline misses were `holdout-util-helper-review`, where the baseline rejected an import the architecture allows. Two discordant pairs give a sign test p of 0.5, so the evidence of improvement was weak.

The application makes no model calls, so there's no app-model suite.
