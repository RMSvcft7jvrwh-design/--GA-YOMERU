# Fable v2 — continuation experiment

2026-12-22 15:31–15:50 JST. Model claude-fable-5-2, effort medium (v1 high), max_tokens 128000, streamed.

Input 26457; output 128000; cost $5.331656. Project cumulative $11.955024 / $48; remaining $36.044976. Console promo credit $36.89, no payment method; balance checked at 15:51 JST.

Stop reason: max_tokens. Delivery incomplete for a second time. No build or test claim.
V1: 14 closed files; cut src/core/identifiers.js. V2: 12 closed files; cut src/app.js. Unique closed files across both: 26.

V2 complete files:
- `README-v2.md`
- `src/core/identifiers.js`
- `src/core/dict-api.js`
- `src/core/explain.js`
- `src/core/lang-java.js`
- `src/core/lang-javascript.js`
- `src/core/lang-python.js`
- `src/core/simple.js`
- `src/core/zip.js`
- `src/core/project.js`
- `src/core/analyze.js`
- `src/worker.js`

The cutoff is preserved exactly, rather than treated as a complete source file. No source modifications by Tsumugi. Next pass must re-emit src/app.js and missing files; all existing closed files remain unchanged unless Fable explicitly replaces them. Raw plaintext parts and exact anonymous response archive both retained.
