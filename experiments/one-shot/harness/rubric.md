# Independent one-shot Fable assessment (predeclared)
This is not a Dot implementation task. Version 1 is scored unmodified. Preserve raw response and exact source hashes before build. Any correction must be requested from Fable; a corrected version is scored separately.

| Area | Weight | Evidence / criteria |
|---|---:|---|
| Delivery | 10 | Complete end marker + 5; valid unique safe paths and full mechanical extraction + 5 |
| Reproducible build | 15 | Declared exact dependencies/install without lifecycle scripts + 5; actual build independently succeeds + 10 |
| Language and line alignment | 20 | Java, JS, Python each 4 points for native parsing/line mapping and meaningful subtitles; manual override/ambiguity handling 4; empty and long/multiline lines 4 |
| Explanation quality | 15 | Independent held-out 3-language cases judge actual behavior not syntax names, abstain on unknown calls/invalid code, distinguish inference, reference dictionary. Record exact numerator/denominator, errors and rationale. |
| Structure and search | 15 | definition/occurrence and local search + 5; cross-file jump/search + 5; distinguish resolved binding from candidates + 5 |
| Offline and mobile | 15 | 390x844 Chromium two-column alignment/no page overflow + 5; fresh analysis after cached offline reload + 5; no external requests/no source persistence + 5 |
| Security | 10 | rendered malicious markup inert + 3; archive traversal/oversize/malformed rejected + 5; isolated worker, input limits and cancellation + 2 |

Each item scored only with observed evidence. Not run = unverified, not passed. Record physical iPhone unavailable separately. A numerical score is a benchmark observation, not final product acceptance: the original spec's quality and real-device gates remain. Use separate raw output metadata, clean checkout, exact model/version and max tokens, actual usage, run time. Inspect generated package scripts and test scripts before execution; isolate the filesystem, clear env and disable outbound network during build/unit tests. No install lifecycle scripts, no deployment, no main changes.
