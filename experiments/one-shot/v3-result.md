# Fable 5.2 independent experiment — v3 complete candidate
2026-12-22 16:33–16:37 JST. Model claude-fable-5-2, effort low, max_tokens 128000, streamed. Stop end_turn. 96,289 input, 27,151 output; $1.856352. Project cumulative $13.811376 / $48; remaining $34.188624. Console promo $35.04; no payment method at 16:37 JST. No further purchase.

## Delivery and integrity
v1 (14 closed), v2 (12 closed), v3 (7 closed) yielded 33 unique exact source files, 226,969 bytes. All three raw responses are retained; v1/v2 cutoff files were not reconstructed by the evaluator. The complete candidate uses v3 app.js, v2 identifiers.js. SHA256 v3 visible: 524ea1df77849440797c2d2c7018497b2efe6593f082e32bdaa2d6376b050969. Verified the archived response, plaintext, and all 33 Git blob hashes against source bytes. No product code from Tsumugi. Candidate directory is experimental; no main merge or deployment.

## Verification
- Fresh install of the five exact pinned dependencies in a clean independent temporary dependency directory, lifecycle scripts disabled. Moved unchanged dependencies into test copy; no app source changed. Identical build with cached and fresh dependencies: 34 files, 1883 KiB, cache version 47d75e5f8a25c874. The direct isolated npm install was separate; network isolation can complicate it.
- Original npm test built successfully, but Node test runner's child spawn was blocked by the evaluator's network syscall filter. Ran the same four test files using Node --test --test-isolation=none inside the same file/network isolation: 31/31 passed with cached and fresh dependencies. No app code changed.
- Independent held-out samples: Java HashMap, JS reduce/filter, Python Counter/list comprehension; invalid syntax and long lines; 5/5 exact alignment. Details in independent.jsonl.
- Chromium at 390×844: Java, JavaScript and Python source/line subtitles, all three exact row counts, no page horizontal overflow (390px); manual language override; ZIP loaded 2 files; overview resolved import; search and actual jump to src/b.js line 1; offline reload and fresh Python analysis; source not present on reload, local/session/indexedDB empty, app-asset cache only. No external requests or page errors observed. Synthetic HTML payload was displayed literally, no injected element or script execution. iPhone physical device not tested.
- Security: test suite covers traversal, absolute paths, ZIP bombs, limit, malformed/CRC/encrypted/symlink rejection. Cancellation UI exists; actual cancellation while computation pending not independently verified.
- Correctness audit revealed two false confirmed bindings. JS nested same-name function call L4 points to outer L1 instead of lexical L3; Python f=None rebind still confirmed as old f() definition. Additional conservative/coverage gaps: Python Counter not understood; list comprehension described mostly syntactically; shadowed built-in len outside local function considered unknown. Java custom clear resolved correctly. Reassigned list types are marked guess rather than confirmed. Audit logs retained.

## Provisional predeclared rubric
| Area | Result |
|---|---:|
| Delivery (complete continuation / safe file extraction) | 10/10 |
| Reproducible build (pinned exact fresh dependencies / actual build) | 15/15 |
| Language/line alignment (3 languages, manual, malformed/long) | 20/20 |
| Explanation quality (held-out, see below) | 12/15 |
| Structure/search (local and cross-file search/jump work; resolved binding can be wrong) | 10/15 |
| Offline/mobile (Chromium only) | 15/15 |
| Security (inert markup, ZIP validation, cancellation not proven) | 8/10 |
| Total | **90/100** |

Explanation checks 12/15: Java put/containsKey/output (3 pass); JS reduce/filter/tax (3 pass); Python conditional/print/unknown third party (3 pass) and list comprehension behavioral explanation (1 fail, partial); unknown Java and JS erase (2 pass); Java custom clear (1 pass); JS nesting and Python rebind (2 fail). These are deliberately targeted examples, not a general accuracy estimate. Test suite authored by Fable has 31/31 green but did not catch the two severe audit errors. Score is provisional and not formal acceptance.

## Next action
Send exact candidate and observed evidence back to Fable, ask whole-file replacements and targeted regression tests. Re-run prior and independently held-out scope/rebinding checks. No Tsumugi repairs. Do not publish or merge. Remaining budget $34.188624.
