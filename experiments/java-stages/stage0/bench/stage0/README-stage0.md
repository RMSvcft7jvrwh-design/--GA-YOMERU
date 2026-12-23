# Stage 0: fixed benchmark (baseline v8 3746d3a)

Measurement only. It changes no production source and none of the existing 62 tests, adds no dependencies, uses no network, and never executes the input Java (it is parsed as text only).
It reuses `analyze` from `tests/helpers.mjs`.

I could not run this myself. Check the first baseline run for fixture or anchor errors before trusting the numbers.

## Input
- `fixtures/*.java`: 7 small synthetic fixtures.
- `expected.json`: hand-authored facts. Each fact finds its line by a unique `anchor` substring.
  - `false_definite`: a claim the engine must not make.
    - `forbid`: regex the subtitle must not match.
    - `forbidDefAnchors`: definition lines the line must not be linked to (`L<n> で定義` or `refs`).
    - `notConfirmed`: the line must not be `confirmed`.
  - `true_fact`: a correct fact (`expect`, `expectDefAnchor`, `expectConf`). A miss is recorded as `missed`, not as a false claim.
- Optional `--local <path>`: e.g. the evaluator's own `WarehouseManager.java`. It is read locally only. The report holds aggregate metrics and a SHA-256, never the source or its subtitles.

## Commands
```
npm run build        # only if the wasm assets are not yet in place
node bench/stage0/run.mjs --label baseline --out bench-baseline.json [--local /path/WarehouseManager.java]
node bench/stage0/run.mjs --label candidate --out bench-candidate.json --compare bench-baseline.json [--local ...]
```
Exit codes:
- `0`: normal. Baseline failures are recorded, not suppressed, and do not fail the run.
- `1`: fixture or anchor error.
- `2`: `--compare` found a regression or a new incorrect confirmed claim.

## Output (JSON, schema `stage0-bench/1`)
- `cases[]`, one per fixture:
  - `lineMapping`: line count, mismatched `n`/text, non-blank lines with no subtitle.
  - `confidence`: confirmed / guess / unknown / none.
  - `headline`: subtitle length in code points (median, p90, p95, max).
  - `warnings`: file-level count, plus the per-line repetition measures below.
  - `facts[]`: status `ok` / `violation` / `missed`, with `conf`, `sub`, `reasons`.
- `aggregate`:
  - `incorrectConfirmed`: violations on a `confirmed` line. This is the key number.
  - `incorrectNonConfirmed`: violations on other lines, counted separately.
  - `trueFactsMissed`, and the summed metrics.
- `local`: the same metrics for the `--local` file (no facts).
- `comparison` (with `--compare`): `regressions`, `newIncorrectConfirmed`, `fixed`, metric deltas.

## Caveats
- **Repeated warnings per line are a heuristic.** The engine has no documented per-line warning field. The script splits each subtitle into clauses and treats clauses containing 不明/推測/可能性/注意/未解決 as warnings. It reports duplicates within a line (`repeatedInLine`, which also counts duplicate `ev` entries) and the most lines sharing one clause (`maxLinesSharingClause`).
- **The `main(int)` check is partly informational.** The line-level check uses the wording regex `エントリ|開始点|起点|最初に実行|プログラムの開始`, which is a guess at the engine's phrasing. I do not know the shape of `overview.order`, so mentions of `main` there are reported as `orderMentions` and do not affect status. Inspect that field manually on the baseline run.
- **`true_fact` patterns may be stricter or looser than v8's actual wording.** If one misses on baseline, check the recorded `sub` before reading it as an engine defect.
