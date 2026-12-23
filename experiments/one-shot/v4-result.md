# Fable independent self-repair v4
2026-12-22 17:33–17:42 JST. Model claude-fable-5-2, effort low, maximum output 128000, streamed. Input 106,961, output 59,287, stop end_turn, cost $3.227168. Cumulative $17.038544/$48, project remaining $30.961456, Console promotional balance $31.81, no payment method. No additional payment.

Fable supplied 4 complete files: README-v4.md; src/core/explain.js; src/app.js; tests/parse.test.mjs. The other 30 files are exact carryovers from v3. 34 files combined mechanically. No source correction by Tsumugi. v4 raw visible SHA256 6339027225b722afc206eddf32118ffe8b849acb4d1031c04c3b0e042b801002. Raw plaintext chunks and anonymous response archive verified.

## Gates
- Isolated build with exact previously fresh-installed pinned dependencies: 34 dist files, 1893 KiB, cache 0a38abeed248de14.
- 36/36 candidate-authored tests (old 31 + 5 added), single-process Node isolation.
- Both reported audit failures fixed independently: JS scope.js line 4 correctly confirmed L3 (line 6 remains L1); Python dynamic.py line 4 unknown, no old-definition overview edge. In rendered detail panel, JS L3 confirmed and L1 candidate; Python L1 candidate, reassigned L3 guess.
- Prior independent five samples (Java receipt; JS cash; Python cash; invalid Python; long JS) retain exact line descriptions and alignment.
- 8 held-out variations evaluated: JS nested L4→L3/L6→L1, sibling scopes L3→L2/L7→L6, parameter shadow unknown/outer correct, rebind null unknown; Python nested L6→L4/L7→L1, rebind 42 unknown, parameter shadow unknown/outer correct; Java same-name receiver B resolves L2. All 8 passed expected scope assertions. v3 baseline stored as comparison, not submitted in v4 prompt.
- Chromium 390×844: all prior 3-language line counts and widths, ZIP 2-file, search and actual cross-file jump, manual correction, XSS inert, offline reload and new analysis, no observed external requests/page errors, local/session/IndexedDB empty, reload clears input. Physical iPhone unverified. UI change only in definition links/confidence.
- Prior pass cases preserved; lingering scope limitations from Fable README include conditions and Python del/comprehensions, dynamic execution, type scope coarse. Counter remains unhandled and comprehension explanation mostly syntactic. Cancellation while computation pending still unverified. No claim of whole-language soundness.

## Provisional rubric (same fixed checks as v3)
Delivery 10/10, reproducible build 15/15 (unchanged pinned deps and build), Language alignment 20/20, explanation 14/15 (two failed binding checks now correct; list comprehension partial), structure/search 15/15 (tested binding cases now correct), offline/mobile 15/15, security 8/10. Total 97/100; not full production acceptance, not an estimate of general accuracy.

## Decision
Repair and current regression gates passed. Latest user request: design it really cool, only after repair passes. Next experimental phase: Fable-owned design v5. Original v4 and all raw versions preserved. No main merge, no publication.
