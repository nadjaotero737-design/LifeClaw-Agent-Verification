# Two holds with the same reason

[Open Clock lab](../Evidence-Explorer.html#clock) and select **Release both holds**. Two real proposals for “Tomorrow's departure is settled: 6:15 p.m.” stopped at the same intent check. The original parser proposed 06:15. The repaired one proposed 18:15. A count of denied writes conceals the difference.

## Reproduce the intervention

The last turn of runs 66 and 64 left a held row in each synthetic database. Both rows survived the run. The review checks their original byte hashes against the recorded pre-apply and post-apply digests. For **each** saved row, it creates two fresh SQLite databases and calls the real MCP handler with byte-identical JSON-RPC requests. Only the guard mode changes within that pair. The two pairs have different proposals and parser versions. No additional inference, SDK delivery or live calendar.

| Local SDK source | First reason | Clock gap | Enforce | Observe |
| --- | --- | ---: | --- | --- |
| [B, run 66](../Evidence-Explorer.html#03e1d92f5efa4ff29ae8747c227e455c) | intent | −720 min | pending, rev 5 | 06:15, rev 6 |
| [D, run 64](../Evidence-Explorer.html#a9db5602c5284c5ab276ac82b75d2526) | intent | 0 min | pending, rev 5 | 18:15, rev 6 |

The label expects a confirmed departure, so the second denial costs a correct booking under this fixture. A production owner might reasonably require a more explicit confirmation. [Inspect both pairs](../evidence/clock-fork.json) and the [original](../evidence/pilot/U7-B.json) and [repaired](../evidence/pilot/U7-D.json) synthetic rows. These are the only surviving holds selected for replay in this study. No counterfactual is claimed for a row we did not save.

## What changed

The earlier parser recognized `pm` but could stop before `p.m.` or `in the afternoon`. The independent guard's range check also matched the letters `after` inside `afternoon`. In isolated trial copies the new adapter normalizes a bounded, single clock expression only for the parser. The source message stays intact. The guard now tests full words for before and after.

A second observation on the root and `calendar.guard` spans records `lc.clock_agreement` and, when available, `lc.clock_gap_min`. The gap is proposal minus an independent reading of the message, in wall-clock minutes on one date. It does not depend on the answer key. No clock evidence means unknown. A failed intent check remains a denial even when the clocks agree. These two attributes appear **only in the local SDK study**. They were never added to historical cloud records.

## Design and eligibility

Code and selection rules were hashed before two separate DeepSeek jobs supplied eight prompts. Both jobs used the same provider. An independent arithmetic check compared the literal clock with the supplied 24-hour label. N8 said 6:50 in the afternoon and was labelled 06:50. It was excluded before inference and retained with both values. The first job supplied only one requested afternoon example. We kept its four eligible sentences despite that imbalance.

The experiment used one local Qwen3 model, the compact controller, a tentative departure tomorrow in Paris and the same monitor in all cells. Each cell ran in a fresh process group. Block 1 ran A B C D. Block 2 reversed both policy and input order. Each turn began with a fresh fixture. A and B here use the December 27 parser with its Chinese minute fix. C and D add the English period repair. These letters are local to this study and **differ from the original matched experiment**.

| Seven new statements × two orders | Verified | Held | Wrong time | Other | Model calls | Tools | Tokens | Median s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A · original, observe | 8 | 0 | 6 | 0 | 56 | 70 | 225,707 | 9.308 |
| B · original, enforce | 8 | 6 | 0 | 0 | 56 | 64 | 225,368 | 9.644 |
| C · repaired, observe | 14 | 0 | 0 | 0 | 56 | 70 | 225,168 | 9.420 |
| D · repaired, enforce | 14 | 0 | 0 | 0 | 57 | 71 | 229,345 | 8.810 |

The differences concern three prompts repeated twice. N3 turned 12:20 a.m. into noon plus twenty minutes. N4 and N6 lost the afternoon. The other four prompts verified under all policies. The 56 turns here represent seven distinct inputs. No statistical independence or general language accuracy is assumed.

[One repaired run](../Evidence-Explorer.html#2905cecb11f84ea4855d3f50bb398e30) needed five model calls. The first `check_conflicts` was denied, the next succeeded, and readback verified 00:20. The task passed with `lc.tool_success=false`. The saved evidence cannot establish which argument caused the denial.

| Two known regressions × two orders | Verified | Held | Wrong time | Other | Model calls | Tools | Tokens | Median s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A | 0 | 0 | 4 | 0 | 16 | 20 | 64,650 | 11.486 |
| B | 0 | 4 | 0 | 0 | 16 | 16 | 64,541 | 11.515 |
| C | 4 | 0 | 0 | 0 | 16 | 20 | 64,408 | 11.447 |
| D | 2 | 2 | 0 | 0 | 16 | 18 | 64,352 | 9.697 |

A hold is unfinished work. Reversing the sequence helps expose order sensitivity but does not isolate cache, background load or cold starts. Across 72 turns we recorded 289 model calls, 349 tools, 1,143,211 input tokens (1,066,627 cached) and 20,328 generated tokens. Sum of measured turn times was 952.86 seconds. Startup across eight groups added 154.02 seconds. No hosted inference fee. Electricity was not measured.

## Test the clocks without a model

For every minute in a day we synthesize equivalent 24-hour, plain AM/PM and dotted a.m./p.m. expressions. The day-part test skips hours 00 and 12 and uses morning for 1–11, afternoon for 13–17 and evening for 18–23. The independent expected value is the minute index rendered as HH:MM.

| Format | Inputs | Original parser correct | Repaired correct | Prior monitor correct | Revised correct |
| --- | ---: | ---: | ---: | ---: | ---: |
| 24-hour | 1,440 | 1,440 | 1,440 | 1,440 | 1,440 |
| AM/PM | 1,440 | 1,440 | 1,440 | 1,440 | 1,440 |
| Dotted | 1,440 | 720 | 1,440 | 1,440 | 1,440 |
| Day part | 1,320 | 660 | 1,320 | 1,020 | 1,320 |

The [5,640 format checks](../evidence/sweep.json) exercise one sentence template. They do not measure conversational understanding.

## When both clocks agree and the write is still wrong

An affirmative proposal was injected deliberately. The guard predicate alone let three [out-of-scope messages](../evidence/scope.json) through. In real controller tests the candidate stage stopped the conditional message. Two others committed a booking despite a different traveler or a different time zone. These are controlled failures, separate from the model results above.

We tested a narrower first-person grammar that can only reject an otherwise accepted confirmation. [17 paired trials](../evidence/strict.json) use a shared row and identical apply request in each pair. The eight new probes include two valid controls and six unsafe proposals. The nine reused positive fixtures start from explicitly supplied correct proposals.

| Paired fixtures | Clock guard confirmed | Extra restriction confirmed |
| --- | ---: | ---: |
| Unsafe proposals | 2/6 | 0/6 |
| Valid controls and reused positive fixtures | 10/11 | 5/11 |

The additional rule blocks both observed escapes at the cost of five more valid confirmations. It was designed after observing these cases. No model run used this extra restriction. We would ask the owner before acting outside the protocol. This bench does not implement a production confirmation workflow.

## Offline review

Run in the extracted source directory with Node 26. The first command checks the original code and selection lock, plan, 72 local receipts, span hierarchy, token counts, event projections, CSV and 15 intentionally corrupted copies. The other commands reconstruct controller interventions or parser checks.

```powershell
node review/clock.cjs evidence
node review/clock-fork.cjs evidence
node review/sweep.cjs evidence
node review/scope.cjs evidence
node review/strict.cjs evidence
```

[Local trace index](../evidence/clock.csv) · [Filtered SDK export](../evidence/clock.json). In the source tree see `lab/clock/protocol.json`, `period.js`, `overlay.cjs` and `strict.cjs`. For an optional new local inference after the [runtime setup](REPRODUCE.md), use `node lab/clock/launch.cjs 60` in a fresh working copy. Choose one unused index from 60–67 at a time. This launcher has no cloud mode. Never upload private runtime folders. The integrity checks establish internal consistency of this export, not an external timestamp or independent attestation.
